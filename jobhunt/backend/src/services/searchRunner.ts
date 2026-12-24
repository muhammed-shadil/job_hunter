import type { SearchCheckpoint } from "@prisma/client";
import { prisma } from "../config/db.js";
import { normalizeJob } from "../integrations/job-sources/normalizers/JobNormalizer.js";
import { getProvider } from "../integrations/job-sources/registry.js";
import { DAY_MS, daysBefore } from "../utils/dates.js";
import { conflict, errorMessage, HttpError, notFound } from "../utils/errors.js";
import { parseList, parseObject } from "../utils/json.js";
import { log } from "../utils/logger.js";
import { createMutex } from "../utils/mutex.js";
import { ingestJob } from "./ingestService.js";
import { coreTerms, createMatcher, matchJob, passesFilters } from "./matching.js";
import { recordSourceResult } from "./sourceService.js";

export type Trigger = "INITIAL" | "MANUAL" | "SCHEDULED" | "CATCH_UP" | "AUTO_RETRY" | "RETRY";
export type Mode = "HISTORICAL" | "INCREMENTAL" | "RECONCILIATION";
export interface QueryItem { text: string; enabled: boolean }

interface PlanConfig { historicalDays: number; historicalFrom: Date | null; historicalTo: Date | null }
interface PlanSchedule { overlapDays: number; reconcileEveryDays: number; reconcileWindowDays: number }

/** Decides, per source, which period to search. A source that never finished its history keeps retrying the history. */
export function planWindow(
  config: PlanConfig,
  schedule: PlanSchedule | null,
  cp: Pick<SearchCheckpoint, "historicalFrom" | "historicalCompletedAt" | "checkpointAt" | "lastReconciledAt"> | null,
  now: Date,
): { mode: Mode; from: Date; to: Date } {
  if (!cp?.historicalCompletedAt || !cp.checkpointAt)
    return { mode: "HISTORICAL", from: cp?.historicalFrom ?? config.historicalFrom ?? daysBefore(now, config.historicalDays), to: config.historicalTo && config.historicalTo < now ? config.historicalTo : now };
  const s = schedule ?? { overlapDays: 3, reconcileEveryDays: 7, reconcileWindowDays: 30 };
  const incrementalFrom = daysBefore(cp.checkpointAt, s.overlapDays);
  const lastFull = cp.lastReconciledAt ?? cp.historicalCompletedAt;
  if (s.reconcileEveryDays > 0 && now.getTime() - lastFull.getTime() >= s.reconcileEveryDays * DAY_MS - 3600_000) {
    const from = daysBefore(now, s.reconcileWindowDays);
    return { mode: "RECONCILIATION", from: from < incrementalFrom ? from : incrementalFrom, to: now };
  }
  return { mode: "INCREMENTAL", from: incrementalFrom, to: now };
}

const createLock = createMutex();
const queue = createMutex();
const running = new Map<string, AbortController>();
export const isSearching = () => running.size > 0;

/** Sources in this configuration that can really run now. */
async function runnableSources(sourcesJson: string) {
  const enabled = new Set((await prisma.jobSource.findMany({ where: { enabled: true } })).map((s) => s.id));
  return parseList(sourcesJson).filter((id) => {
    const provider = getProvider(id);
    return provider?.search && enabled.has(id) && !provider.unavailableReason();
  });
}

export function enqueueSearch(configurationId: string, trigger: Trigger, options: { sourceIds?: string[]; scheduleId?: string; retryOfId?: string } = {}) {
  return createLock(async () => {
    const config = await prisma.jobSearchConfiguration.findUnique({ where: { id: configurationId }, include: { schedule: true, checkpoints: true } });
    if (!config) throw notFound("Search configuration");
    const active = await prisma.searchExecution.findFirst({ where: { configurationId, status: { in: ["PENDING", "RUNNING"] } } });
    if (active) throw conflict("This search is already running.");
    const available = await runnableSources(config.sourcesJson);
    const sourceIds = options.sourceIds ? available.filter((id) => options.sourceIds!.includes(id)) : available;
    if (!sourceIds.length) throw new HttpError(422, "None of the selected sources can be searched automatically right now. Check Job Sources.");
    if (!parseList<QueryItem>(config.queriesJson).some((q) => q.enabled)) throw new HttpError(422, "This search has no enabled keywords.");

    const now = new Date();
    const execution = await prisma.searchExecution.create({
      data: {
        configurationId, trigger, retryOfId: options.retryOfId, scheduleId: options.scheduleId ?? config.schedule?.id,
        sources: {
          create: sourceIds.map((sourceId) => {
            const plan = planWindow(config, config.schedule, config.checkpoints.find((c) => c.sourceId === sourceId) ?? null, now);
            return { sourceId, mode: plan.mode, windowFrom: plan.from, windowTo: plan.to };
          }),
        },
      },
    });
    running.set(execution.id, new AbortController());
    void queue(() => execute(execution.id)).catch((e) => log.error(`Execution ${execution.id} crashed`, e));
    return execution;
  });
}

export function cancelExecution(id: string) {
  const controller = running.get(id);
  if (!controller) throw conflict("This search is not running.");
  controller.abort();
}

/** Resolves when every queued search has finished. Used by tests and shutdown. */
export const whenIdle = () => queue(async () => {});

async function execute(executionId: string) {
  const controller = running.get(executionId)!;
  try {
    const execution = await prisma.searchExecution.update({
      where: { id: executionId }, data: { status: "RUNNING", startedAt: new Date() },
      include: { sources: true, configuration: true },
    });
    log.info(`Search started: ${execution.configuration.name} (${execution.trigger})`);
    await Promise.all(execution.sources.map((s) => runSource(execution, s, controller.signal)));

    const done = await prisma.searchExecutionSource.findMany({ where: { executionId } });
    const sum = (key: "fetched" | "matched" | "newJobs" | "duplicates") => done.reduce((n, s) => n + s[key], 0);
    const completed = done.filter((s) => s.status === "COMPLETED").length;
    const failures = done.length - completed;
    const status = failures === 0 ? "COMPLETED" : done.every((s) => s.status === "FAILED") ? "FAILED" : "PARTIALLY_COMPLETED";
    const finishedAt = new Date();
    await prisma.searchExecution.update({
      where: { id: executionId },
      data: { status, finishedAt, failures, fetched: sum("fetched"), matched: sum("matched"), newJobs: sum("newJobs"), duplicates: sum("duplicates") },
    });
    if (execution.scheduleId)
      await prisma.scheduledSearch.updateMany({ where: { id: execution.scheduleId }, data: { lastRunAt: finishedAt, ...(status === "COMPLETED" ? { lastSuccessAt: finishedAt } : {}) } });
    log.info(`Search finished: ${execution.configuration.name} ${status}, ${sum("newJobs")} new, ${sum("duplicates")} duplicates, ${failures} source failures`);
  } catch (error) {
    log.error("Search failed", error);
    await prisma.searchExecution.updateMany({ where: { id: executionId }, data: { status: "FAILED", finishedAt: new Date(), error: errorMessage(error) } });
  } finally {
    running.delete(executionId);
  }
}

type ExecutionWithConfig = { id: string; configuration: { id: string; profileId: string; queriesJson: string; excludeKeywordsJson: string; countriesJson: string; workModesJson: string; employmentTypesJson: string; matchDescription: boolean; maxResultsPerProvider: number } };

async function runSource(execution: ExecutionWithConfig, run: { id: string; sourceId: string; mode: string; windowFrom: Date; windowTo: Date }, signal: AbortSignal) {
  const config = execution.configuration;
  const provider = getProvider(run.sourceId)!;
  const isHistorical = run.mode === "HISTORICAL";
  const key = { configurationId_sourceId: { configurationId: config.id, sourceId: run.sourceId } };
  await prisma.searchExecutionSource.update({ where: { id: run.id }, data: { status: "RUNNING", startedAt: new Date() } });
  await prisma.searchCheckpoint.upsert({
    where: key,
    create: { configurationId: config.id, sourceId: run.sourceId, lastAttemptAt: new Date(), historicalFrom: run.windowFrom, historicalTo: run.windowTo, historicalStatus: "RUNNING" },
    update: { lastAttemptAt: new Date(), ...(isHistorical ? { historicalFrom: run.windowFrom, historicalTo: run.windowTo, historicalStatus: "RUNNING" } : {}) },
  });

  const queries = parseList<QueryItem>(config.queriesJson).filter((q) => q.enabled).map((q) => q.text);
  const matcher = createMatcher(queries, parseList(config.excludeKeywordsJson), config.matchDescription);
  const filter = { countries: parseList(config.countriesJson), workModes: parseList(config.workModesJson), employmentTypes: parseList(config.employmentTypesJson) };
  const count = { pages: 0, fetched: 0, matched: 0, newJobs: 0, duplicates: 0 };
  const seen = new Set<string>();
  const errors: string[] = [];
  let limitation: string | undefined;

  try {
    const source = await prisma.jobSource.findUniqueOrThrow({ where: { id: run.sourceId } });
    const pages = provider.search!({
      queries, terms: coreTerms(queries), from: run.windowFrom, to: run.windowTo, countries: filter.countries, matchDescription: config.matchDescription,
      settings: { ...provider.defaultSettings, ...parseObject(source.settingsJson) }, titleMatches: (title) => matchJob(matcher, title) !== null, signal,
    });
    let next = await pages.next();
    while (!next.done) {
      if (signal.aborted) throw new Error("Search cancelled");
      count.pages++;
      count.fetched += next.value.fetched;
      for (const raw of next.value.jobs) {
        const job = normalizeJob(raw);
        if (!job || seen.has(job.externalId)) continue;
        seen.add(job.externalId);
        // Jobs without a posting date are kept: the date is shown as unavailable.
        if (job.postedAt && (job.postedAt < run.windowFrom || job.postedAt > run.windowTo)) continue;
        const matchedQuery = matchJob(matcher, job.title, job.description);
        if (!matchedQuery || !passesFilters(job, filter)) continue;
        if (count.matched >= config.maxResultsPerProvider) {
          errors.push(`Reached your limit of ${config.maxResultsPerProvider} results for this source. Raise it to collect the rest.`);
          break;
        }
        count.matched++;
        const result = await ingestJob(job, { profileId: config.profileId, sourceId: run.sourceId, configurationId: config.id, executionId: execution.id, matchedQuery, isHistorical });
        if (result.isNew) count.newJobs++;
        else count.duplicates++;
      }
      // Saved page by page, so progress is visible and an interruption loses nothing already found.
      await prisma.searchExecutionSource.update({ where: { id: run.id }, data: count });
      if (errors.length) {
        await pages.return({});
        break;
      }
      next = await pages.next();
    }
    if (next.done) {
      limitation = next.value.limitation;
      errors.push(...(next.value.errors ?? []));
    }
  } catch (error) {
    errors.push(errorMessage(error));
    if (!signal.aborted) log.warn(`${provider.name}: ${errorMessage(error)}`);
  }

  const error = errors.length ? errors.join("; ").slice(0, 2000) : null;
  const status = !error ? "COMPLETED" : count.pages > 0 ? "PARTIALLY_COMPLETED" : "FAILED";
  await prisma.searchExecutionSource.update({ where: { id: run.id }, data: { ...count, status, error, limitation, finishedAt: new Date() } });
  // The checkpoint moves only after a complete success, so whatever was missed is searched again.
  await prisma.searchCheckpoint.update({
    where: key,
    data: error
      ? { lastError: error, ...(isHistorical ? { historicalStatus: status } : {}) }
      : {
          lastError: null, checkpointAt: run.windowTo,
          ...(isHistorical ? { historicalStatus: "COMPLETED", historicalCompletedAt: new Date() } : {}),
          ...(run.mode === "RECONCILIATION" ? { lastReconciledAt: new Date() } : {}),
        },
  });
  if (!signal.aborted) await recordSourceResult(run.sourceId, error);
}

export async function retryExecution(id: string, trigger: Trigger = "RETRY") {
  const execution = await prisma.searchExecution.findUnique({ where: { id }, include: { sources: true } });
  if (!execution) throw notFound("Search execution");
  const sourceIds = execution.sources.filter((s) => s.status !== "COMPLETED").map((s) => s.sourceId);
  if (!sourceIds.length) throw conflict("Every source in this run succeeded; there is nothing to retry.");
  return enqueueSearch(execution.configurationId, trigger, { sourceIds, retryOfId: id });
}
