import type { Job, Prisma } from "@prisma/client";
import { prisma } from "../config/db.js";
import type { NormalizedJob } from "../integrations/job-sources/normalizers/JobNormalizer.js";
import { DAY_MS } from "../utils/dates.js";
import { createMutex } from "../utils/mutex.js";

export interface IngestContext {
  profileId: string;
  sourceId: string;
  configurationId?: string;
  executionId?: string;
  matchedQuery?: string | null;
  isHistorical?: boolean;
  isManual?: boolean;
}
export interface IngestResult {
  jobId: string;
  profileJobId: string;
  /** False when this profile already had the job. */
  isNew: boolean;
}
type Tx = Prisma.TransactionClient;

/** Two dated postings further apart than this are treated as separate openings. */
const SAME_VACANCY_DAYS = 45;

async function findExisting(tx: Tx, job: NormalizedJob, sourceId: string): Promise<Job | null> {
  // 1. The same listing on the same source.
  const own = await tx.jobSourceListing.findUnique({ where: { sourceId_externalId: { sourceId, externalId: job.externalId } }, include: { job: true } });
  if (own) return own.job;
  // 2. The same page, reached through another source (for example Google).
  const sameUrl = await tx.jobSourceListing.findFirst({ where: { canonicalUrl: job.canonicalUrl }, include: { job: true } });
  if (sameUrl) return sameUrl.job;
  // 3. The same vacancy on another source: identical title, company and place. All three must be known.
  if (!job.normalizedCompany || !job.normalizedTitle || /^(raw:|remote:)$/.test(job.locationKey)) return null;
  const candidates = await tx.job.findMany({
    where: { normalizedCompany: job.normalizedCompany, normalizedTitle: job.normalizedTitle, locationKey: job.locationKey },
    include: { listings: { select: { sourceId: true } } },
    orderBy: { firstDiscoveredAt: "asc" },
  });
  return (
    candidates.find(
      (c) =>
        // One source giving two IDs means it considers them two vacancies.
        !c.listings.some((l) => l.sourceId === sourceId) &&
        (!c.jobPostedAt || !job.postedAt || Math.abs(c.jobPostedAt.getTime() - job.postedAt.getTime()) <= SAME_VACANCY_DAYS * DAY_MS),
    ) ?? null
  );
}

/** Fields a later sighting may fill in, never overwrite. */
function missingFields(existing: Job, job: NormalizedJob): Prisma.JobUpdateInput {
  const data: Record<string, unknown> = {};
  const offer: Partial<Record<keyof Job, unknown>> = {
    companyWebsite: job.companyWebsite, locationText: job.locationText, country: job.country, region: job.region, city: job.city,
    remoteEligibilityJson: job.remoteEligibility ? JSON.stringify(job.remoteEligibility) : null, salaryText: job.salaryText,
    experience: job.experience, employmentType: job.employmentType, description: job.description, jobPostedAt: job.postedAt,
  };
  for (const [key, value] of Object.entries(offer)) if (value !== null && value !== undefined && existing[key as keyof Job] === null) data[key] = value;
  if (existing.salaryMin === null && existing.salaryMax === null && (job.salaryMin || job.salaryMax))
    Object.assign(data, { salaryMin: job.salaryMin, salaryMax: job.salaryMax, salaryCurrency: job.salaryCurrency, salaryPeriod: job.salaryPeriod });
  if (existing.workMode === "UNKNOWN" && job.workMode !== "UNKNOWN") data.workMode = job.workMode;
  if (existing.skillsJson === "[]" && job.skills.length) data.skillsJson = JSON.stringify(job.skills);
  if (job.sourceUpdatedAt && (!existing.sourceUpdatedAt || job.sourceUpdatedAt > existing.sourceUpdatedAt)) data.sourceUpdatedAt = job.sourceUpdatedAt;
  return data;
}

// Sources run in parallel; without this lock two of them could insert the same vacancy at once.
const serialize = createMutex();

export const ingestJob = (job: NormalizedJob, ctx: IngestContext): Promise<IngestResult> =>
  serialize(() =>
    prisma.$transaction(async (tx) => {
      const now = new Date();
      const found = await findExisting(tx, job, ctx.sourceId);
      const record = found
        ? await tx.job.update({ where: { id: found.id }, data: { ...missingFields(found, job), lastSeenAt: now } })
        : await tx.job.create({
            data: {
              title: job.title, normalizedTitle: job.normalizedTitle, company: job.company, normalizedCompany: job.normalizedCompany, locationKey: job.locationKey,
              companyWebsite: job.companyWebsite, locationText: job.locationText, country: job.country, region: job.region, city: job.city, workMode: job.workMode,
              remoteEligibilityJson: job.remoteEligibility ? JSON.stringify(job.remoteEligibility) : null,
              salaryMin: job.salaryMin, salaryMax: job.salaryMax, salaryCurrency: job.salaryCurrency, salaryPeriod: job.salaryPeriod, salaryText: job.salaryText,
              employmentType: job.employmentType, experience: job.experience, description: job.description, skillsJson: JSON.stringify(job.skills),
              jobPostedAt: job.postedAt, sourceUpdatedAt: job.sourceUpdatedAt, firstDiscoveredAt: now, lastSeenAt: now, isManual: ctx.isManual ?? false,
            },
          });

      await tx.jobSourceListing.upsert({
        where: { sourceId_externalId: { sourceId: ctx.sourceId, externalId: job.externalId } },
        create: { jobId: record.id, sourceId: ctx.sourceId, externalId: job.externalId, url: job.url, canonicalUrl: job.canonicalUrl, postedAt: job.postedAt, sourceUpdatedAt: job.sourceUpdatedAt, firstSeenAt: now, lastSeenAt: now },
        update: { lastSeenAt: now, ...(job.sourceUpdatedAt ? { sourceUpdatedAt: job.sourceUpdatedAt } : {}) },
      });

      const existingLink = await tx.profileJob.findUnique({ where: { profileId_jobId: { profileId: ctx.profileId, jobId: record.id } } });
      const link = existingLink ?? (await tx.profileJob.create({ data: { profileId: ctx.profileId, jobId: record.id, isHistorical: ctx.isHistorical ?? false, firstDiscoveredAt: now } }));

      await tx.jobDiscovery.upsert({
        where: { jobId_profileId_sourceId: { jobId: record.id, profileId: ctx.profileId, sourceId: ctx.sourceId } },
        create: { jobId: record.id, profileId: ctx.profileId, sourceId: ctx.sourceId, configurationId: ctx.configurationId, executionId: ctx.executionId, matchedQuery: ctx.matchedQuery, isHistorical: ctx.isHistorical ?? false, discoveredAt: now },
        update: {},
      });
      return { jobId: record.id, profileJobId: link.id, isNew: !existingLink };
    }),
  );
