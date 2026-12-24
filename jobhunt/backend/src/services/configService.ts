import type { JobSearchConfiguration, Prisma } from "@prisma/client";
import { prisma } from "../config/db.js";
import { getProvider, providers } from "../integrations/job-sources/registry.js";
import { computeNextRun } from "../scheduler/nextRun.js";
import { notFound } from "../utils/errors.js";
import { parseList } from "../utils/json.js";
import { generateQueries } from "./queryGenerator.js";
import type { QueryItem } from "./searchRunner.js";
import { getSettings } from "./settingsService.js";

export interface ConfigInput {
  name: string; isActive: boolean; queries: QueryItem[]; excludeKeywords: string[]; countries: string[]; cities: string[]; workModes: string[]; employmentTypes: string[];
  sources: string[]; matchDescription: boolean; historicalDays: number; historicalFrom: Date | null; historicalTo: Date | null; maxResultsPerProvider: number;
}
export const automatedSourceIds = () => providers.filter((p) => p.search).map((p) => p.id);

const toRow = (i: Partial<ConfigInput>) => ({
  name: i.name, isActive: i.isActive, matchDescription: i.matchDescription, historicalDays: i.historicalDays, historicalFrom: i.historicalFrom, historicalTo: i.historicalTo,
  maxResultsPerProvider: i.maxResultsPerProvider,
  queriesJson: i.queries && JSON.stringify(i.queries), excludeKeywordsJson: i.excludeKeywords && JSON.stringify(i.excludeKeywords), countriesJson: i.countries && JSON.stringify(i.countries),
  citiesJson: i.cities && JSON.stringify(i.cities), workModesJson: i.workModes && JSON.stringify(i.workModes), employmentTypesJson: i.employmentTypes && JSON.stringify(i.employmentTypes),
  sourcesJson: i.sources && JSON.stringify(i.sources),
});

const include = { profile: { select: { id: true, name: true, isActive: true, experienceYears: true } }, schedule: true, checkpoints: true, executions: { orderBy: { createdAt: "desc" }, take: 1 } } satisfies Prisma.JobSearchConfigurationInclude;

function present(c: Prisma.JobSearchConfigurationGetPayload<{ include: typeof include }>) {
  const { queriesJson, excludeKeywordsJson, countriesJson, citiesJson, workModesJson, employmentTypesJson, sourcesJson, executions, checkpoints, ...rest } = c;
  return {
    ...rest, queries: parseList<QueryItem>(queriesJson), excludeKeywords: parseList(excludeKeywordsJson), countries: parseList(countriesJson), cities: parseList(citiesJson),
    workModes: parseList(workModesJson), employmentTypes: parseList(employmentTypesJson), sources: parseList(sourcesJson), latestExecution: executions[0] ?? null,
    checkpoints: checkpoints.map((cp) => ({ ...cp, sourceName: getProvider(cp.sourceId)?.name ?? cp.sourceId })),
  };
}

export const listConfigs = async (profileId?: string) =>
  (await prisma.jobSearchConfiguration.findMany({ where: { profileId, profile: { deletedAt: null } }, include, orderBy: { createdAt: "asc" } })).map(present);

export async function getConfig(id: string) {
  const config = await prisma.jobSearchConfiguration.findUnique({ where: { id }, include });
  if (!config) throw notFound("Search configuration");
  return present(config);
}

/** Starting values taken from the resume profile. */
export async function defaultConfig(profileId: string): Promise<ConfigInput> {
  const p = await prisma.resumeProfile.findUnique({ where: { id: profileId } });
  if (!p) throw notFound("Resume profile");
  return {
    name: `${p.targetRole} search`, isActive: true, queries: generateQueries({ targetRole: p.targetRole, skills: parseList(p.skillsJson) }).map((text) => ({ text, enabled: true })),
    excludeKeywords: [], countries: parseList(p.countriesJson), cities: parseList(p.citiesJson),
    workModes: [p.remote && "REMOTE", p.hybrid && "HYBRID", p.onsite && "ONSITE"].filter((m): m is string => Boolean(m)),
    employmentTypes: parseList(p.employmentTypesJson), sources: automatedSourceIds(), matchDescription: false, historicalDays: 30, historicalFrom: null, historicalTo: null, maxResultsPerProvider: 1000,
  };
}

export async function createConfig(profileId: string, input: ConfigInput) {
  const settings = await getSettings();
  const { id } = await prisma.jobSearchConfiguration.create({
    data: {
      ...toRow(input), name: input.name, profileId,
      schedule: { create: { time: settings.scheduleTime, timezone: settings.timezone, nextRunAt: computeNextRun(settings.scheduleTime, settings.timezone, "DAILY") } },
    },
  });
  return getConfig(id);
}

const HISTORY_FIELDS = ["queriesJson", "excludeKeywordsJson", "countriesJson", "workModesJson", "employmentTypesJson", "matchDescription", "historicalDays", "historicalFrom", "historicalTo"] as const satisfies (keyof JobSearchConfiguration)[];

export async function updateConfig(id: string, input: Partial<ConfigInput>) {
  const before = await prisma.jobSearchConfiguration.findUnique({ where: { id } });
  if (!before) throw notFound("Search configuration");
  const after = await prisma.jobSearchConfiguration.update({ where: { id }, data: toRow(input) });
  // Different keywords or places mean the past was never searched for them, so the history is collected again.
  const historyReset = HISTORY_FIELDS.some((f) => String(before[f]) !== String(after[f]));
  if (historyReset) await prisma.searchCheckpoint.updateMany({ where: { configurationId: id }, data: { historicalStatus: "PENDING", historicalFrom: null, historicalTo: null, historicalCompletedAt: null } });
  return { ...(await getConfig(id)), historyReset };
}

export async function updateSchedule(configurationId: string, input: { enabled?: boolean; time?: string; timezone?: string; frequency?: string; overlapDays?: number; reconcileEveryDays?: number; reconcileWindowDays?: number }) {
  const current = await prisma.scheduledSearch.findUnique({ where: { configurationId } });
  if (!current) throw notFound("Schedule");
  const next = { ...current, ...input };
  await prisma.scheduledSearch.update({ where: { configurationId }, data: { ...input, nextRunAt: next.enabled ? computeNextRun(next.time, next.timezone, next.frequency) : null } });
  return getConfig(configurationId);
}
