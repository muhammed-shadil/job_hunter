import { prisma } from "../config/db.js";
import { getSecret, setSecrets } from "../config/secrets.js";
import { getProvider, providers } from "../integrations/job-sources/registry.js";
import type { JobSourceProvider } from "../integrations/job-sources/interfaces/JobSourceProvider.js";
import { DAY_MS } from "../utils/dates.js";
import { badRequest, errorMessage, notFound } from "../utils/errors.js";
import { parseObject } from "../utils/json.js";

export async function syncSources() {
  for (const p of providers) await prisma.jobSource.upsert({ where: { id: p.id }, create: { id: p.id, settingsJson: JSON.stringify(p.defaultSettings ?? {}) }, update: {} });
}

export const requireProvider = (id: string): JobSourceProvider => {
  const provider = getProvider(id);
  if (!provider) throw notFound("Job source");
  return provider;
};

export async function listSources() {
  const rows = new Map((await prisma.jobSource.findMany({ include: { _count: { select: { listings: true } } } })).map((r) => [r.id, r]));
  return providers.map((p) => {
    const row = rows.get(p.id)!;
    const reason = p.unavailableReason();
    const automated = Boolean(p.search);
    const failing = row.lastErrorAt && (!row.lastSuccessAt || row.lastErrorAt > row.lastSuccessAt);
    return {
      id: p.id, name: p.name, integrationType: p.integrationType, homepage: p.homepage, description: p.description, coverage: p.coverage, limitation: p.limitation ?? null,
      automated, canRun: automated && row.enabled && !reason, unavailableReason: automated ? reason : p.limitation ?? null, hasLinks: Boolean(p.buildLinks),
      connection: !automated ? "MANUAL" : reason ? "NEEDS_KEY" : failing ? "ERROR" : row.lastSuccessAt ? "CONNECTED" : "NOT_TESTED",
      credentials: (p.credentials ?? []).map((c) => ({ ...c, configured: Boolean(getSecret(c.key)) })), credentialsHelp: p.credentialsHelp ?? null,
      enabled: row.enabled, settings: { ...p.defaultSettings, ...parseObject(row.settingsJson) },
      lastSuccessAt: row.lastSuccessAt, lastError: row.lastError, lastErrorAt: row.lastErrorAt, listings: row._count.listings,
    };
  });
}

export async function updateSource(id: string, input: { enabled?: boolean; settings?: Record<string, unknown> }) {
  requireProvider(id);
  await prisma.jobSource.update({ where: { id }, data: { enabled: input.enabled, settingsJson: input.settings && JSON.stringify(input.settings) } });
}

export function saveCredentials(id: string, values: Record<string, string | null>) {
  const allowed = new Set((requireProvider(id).credentials ?? []).map((c) => c.key));
  if (Object.keys(values).some((k) => !allowed.has(k))) throw badRequest("Unknown credential for this source");
  setSecrets(values);
}

export const recordSourceResult = (id: string, error: string | null) =>
  prisma.jobSource.update({ where: { id }, data: error ? { lastError: error.slice(0, 1000), lastErrorAt: new Date() } : { lastSuccessAt: new Date(), lastError: null, lastErrorAt: null } });

/** Makes one real request and reports what came back. */
export async function testSource(id: string) {
  const provider = requireProvider(id);
  if (!provider.search) throw badRequest(`${provider.name} has no automated access to test.`);
  const reason = provider.unavailableReason();
  if (reason) throw badRequest(reason);
  const row = await prisma.jobSource.findUniqueOrThrow({ where: { id } });
  const abort = AbortSignal.timeout(60_000);
  const pages = provider.search({
    queries: ["Software Developer"], terms: ["software"], from: new Date(Date.now() - 2 * DAY_MS), to: new Date(), countries: [], matchDescription: false,
    settings: { ...provider.defaultSettings, ...parseObject(row.settingsJson) }, titleMatches: () => false, signal: abort,
  });
  try {
    const first = await pages.next();
    await pages.return({});
    const outcome = first.done ? first.value : null;
    if (outcome?.errors?.length) throw new Error(outcome.errors.join("; "));
    await recordSourceResult(id, null);
    return { ok: true, listings: first.done ? 0 : first.value.fetched, message: first.done ? outcome?.limitation ?? null : null };
  } catch (error) {
    await recordSourceResult(id, errorMessage(error));
    return { ok: false, listings: 0, message: errorMessage(error) };
  }
}
