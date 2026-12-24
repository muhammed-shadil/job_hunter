import { lookup as dnsLookup } from "node:dns";
import { isIP } from "node:net";
import axios from "axios";
import { parse } from "csv-parse/sync";
import { prisma } from "../config/db.js";
import type { RawJob } from "../integrations/job-sources/interfaces/JobSourceProvider.js";
import { canonicalizeUrl, normalizeJob } from "../integrations/job-sources/normalizers/JobNormalizer.js";
import { getProvider, sourceFromUrl } from "../integrations/job-sources/registry.js";
import { parseDate } from "../utils/dates.js";
import { badRequest, errorMessage, notFound } from "../utils/errors.js";
import { ingestJob } from "./ingestService.js";

export interface ImportRow {
  title: string; company?: string | null; url?: string | null; location?: string | null; country?: string | null; salary?: string | null; description?: string | null;
  skills?: string[]; experience?: string | null; source?: string | null; postedAt?: string | Date | null; workMode?: string | null; employmentType?: string | null;
}

export async function importJobs(profileId: string, rows: ImportRow[]) {
  if (!(await prisma.resumeProfile.findFirst({ where: { id: profileId, deletedAt: null } }))) throw notFound("Resume profile");
  const result = { added: 0, duplicates: 0, errors: [] as { row: number; message: string }[], jobIds: [] as string[] };
  for (const [i, row] of rows.entries()) {
    const fail = (message: string) => result.errors.push({ row: i + 1, message });
    if (!row.title?.trim()) { fail("Title is missing"); continue; }
    if (row.postedAt && !parseDate(row.postedAt)) { fail(`"${row.postedAt}" is not a valid posting date (use YYYY-MM-DD)`); continue; }
    const url = row.url?.trim() ?? "";
    let externalId = "";
    if (url) {
      try { externalId = canonicalizeUrl(url); } catch { fail("The link is not a valid http(s) address"); continue; }
    }
    // The link decides the source; the source column is only used when there is no recognisable link.
    const named = row.source?.trim().toLowerCase();
    let sourceId = url ? sourceFromUrl(url) : "other";
    if (sourceId === "other" && named) sourceId = getProvider(named)?.id ?? sourceId;
    const place = [row.location, row.country].filter((p, n, all) => p && (n === 0 || !String(all[0] ?? "").toLowerCase().includes(p.toLowerCase()))).join(", ");
    const raw: RawJob = {
      externalId, url, title: row.title, company: row.company ?? "", location: place || null, workMode: row.workMode, salaryText: row.salary, descriptionHtml: row.description,
      skills: row.skills, experience: row.experience, postedAt: row.postedAt, employmentType: row.employmentType,
    };
    const job = normalizeJob(raw);
    if (!job) { fail("Could not read this row"); continue; }
    const saved = await ingestJob(job, { profileId, sourceId, isManual: true, matchedQuery: null });
    result.jobIds.push(saved.jobId);
    if (saved.isNew) result.added++;
    else result.duplicates++;
  }
  return result;
}

const HEADERS: Record<string, keyof ImportRow> = {
  title: "title", "job title": "title", jobtitle: "title", position: "title", role: "title", company: "company", "company name": "company", url: "url", link: "url", "job url": "url", "original url": "url",
  location: "location", country: "country", salary: "salary", description: "description", "job description": "description", skills: "skills", experience: "experience", source: "source", sources: "source", platform: "source",
  posted: "postedAt", "posted date": "postedAt", "posted on": "postedAt", "date posted": "postedAt", "work mode": "workMode", "employment type": "employmentType",
};

export function parseCsv(text: string): ImportRow[] {
  let records: Record<string, string>[];
  try {
    records = parse(text, { columns: (h: string[]) => h.map((c) => HEADERS[c.trim().toLowerCase()] ?? c), bom: true, skip_empty_lines: true, relax_column_count: true, trim: true });
  } catch (error) {
    throw badRequest(`Could not read this CSV: ${errorMessage(error)}`);
  }
  if (records.length > 5000) throw badRequest("A CSV can hold at most 5,000 rows.");
  if (records.length && !("title" in records[0])) throw badRequest('The CSV needs a header row with at least a "Title" column.');
  // Undo the leading apostrophe that our own export adds against spreadsheet formulas.
  return records.map(({ skills, ...r }) => {
    const row = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v ?? "").replace(/^'(?=[=+\-@])/, "")]));
    return { ...row, skills: skills?.split(/[;,]/).map((s) => s.trim()).filter(Boolean) } as unknown as ImportRow;
  });
}

const isPrivate = (ip: string) => /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1?$|::ffff:|f[cd]|fe[89ab])/i.test(ip);
const assertPublic = (hostname: string) => {
  const host = hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || (isIP(host) && isPrivate(host))) throw badRequest("That address is on your own network.");
};

const web = axios.create({
  timeout: 20_000, maxContentLength: 8 * 1024 * 1024, responseType: "text", maxRedirects: 4,
  headers: { "User-Agent": "JobHunt/1.0 (personal local job search)", Accept: "text/html" },
  beforeRedirect: (options: Record<string, string>) => assertPublic(options.hostname),
  lookup: ((hostname: string, options: object, callback: (e: Error | null, address: unknown, family?: number) => void) =>
    dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) return callback(error, []);
      if (addresses.some((a) => isPrivate(a.address))) return callback(new Error("That address is on a private network"), []);
      callback(null, addresses);
    })) as never,
});

/** Minimal robots.txt check: the longest matching rule for "*" wins. */
export function robotsAllows(robots: string, path: string): boolean {
  let applies = false;
  let lastWasAgent = false;
  let best = { length: -1, allow: true };
  for (const line of robots.split(/\r?\n/)) {
    const m = line.replace(/#.*/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const [, rawKey, value] = m;
    const key = rawKey.toLowerCase();
    if (key === "user-agent") {
      applies = (lastWasAgent && applies) || value === "*" || value.toLowerCase() === "jobhunt";
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!applies || !value || (key !== "allow" && key !== "disallow")) continue;
    const re = new RegExp(`^${value.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\$$/, "$")}`);
    if (re.test(path) && (value.length > best.length || (value.length === best.length && key === "allow"))) best = { length: value.length, allow: key === "allow" };
  }
  return best.allow;
}

type Ld = Record<string, unknown>;
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : null);

/** Finds schema.org JobPosting data, which sites publish specifically for machines to read. */
export function extractJobPosting(html: string): ImportRow | null {
  for (const [, body] of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try { data = JSON.parse(body.trim()); } catch { continue; }
    const nodes = asArray(data).flatMap((n) => [n as Ld, ...(asArray((n as Ld)?.["@graph"]) as Ld[])]);
    const post = nodes.find((n) => asArray(n?.["@type"]).includes("JobPosting"));
    if (!post) continue;
    const places = (asArray(post.jobLocation) as Ld[]).map((l) => {
      const a = (l?.address ?? {}) as Ld;
      const country = a.addressCountry as Ld | string | undefined;
      return typeof l?.address === "string" ? l.address : [a.addressLocality, a.addressRegion, typeof country === "object" ? country?.name : country].map(str).filter(Boolean).join(", ");
    }).filter(Boolean);
    const salary = post.baseSalary as Ld | undefined;
    const value = (salary?.value ?? {}) as Ld;
    const range = typeof salary?.value === "object" ? [str(value.minValue), str(value.maxValue)].filter(Boolean).join(" - ") || str(value.value) : str(salary?.value);
    const org = post.hiringOrganization as Ld | string | undefined;
    return {
      title: str(post.title) ?? "", company: typeof org === "object" ? str(org?.name) : org ?? null, location: places.join(" / ") || null,
      salary: range ? [range, str(salary?.currency), str(value.unitText)?.toLowerCase()].filter(Boolean).join(" ") : null, description: str(post.description),
      postedAt: str(post.datePosted), employmentType: asArray(post.employmentType).map(str).join(", ") || null, workMode: post.jobLocationType === "TELECOMMUTE" ? "remote" : null,
      skills: str(post.skills)?.split(/[,;]/).map((s) => s.trim()).filter(Boolean),
    };
  }
  return null;
}

/** Reads one job page the user pasted, only where the site allows it. Otherwise returns the source and a reason. */
export async function previewUrl(input: string) {
  let url: URL;
  let canonicalUrl: string;
  try {
    url = new URL(input.trim());
    canonicalUrl = canonicalizeUrl(input);
  } catch {
    throw badRequest("Enter a full http(s) link.");
  }
  const sourceId = sourceFromUrl(input);
  const provider = getProvider(sourceId)!;
  const existing = await prisma.jobSourceListing.findFirst({ where: { canonicalUrl }, select: { jobId: true } });
  const base = { source: sourceId, sourceName: provider.name, existingJobId: existing?.jobId ?? null };
  const manual = (reason: string) => ({ ...base, autofilled: false, reason, job: null });
  if (provider.integrationType === "MANUAL" && sourceId !== "other") return manual(`${provider.name} does not permit automated reading, so JobHunt did not open the page. Copy the details in yourself.`);

  assertPublic(url.hostname);
  try {
    const robots = await web.get<string>(`${url.origin}/robots.txt`).then((r) => r.data, (e) => (axios.isAxiosError(e) && e.response && e.response.status < 500 ? "" : Promise.reject(e)));
    if (!robotsAllows(String(robots), url.pathname + url.search)) return manual("This site's robots.txt asks programs not to read this page. Copy the details in yourself.");
    const { data } = await web.get<string>(url.href);
    const job = extractJobPosting(String(data));
    return job?.title ? { ...base, autofilled: true, reason: null, job } : manual("This page has no machine-readable job data. Copy the details in yourself.");
  } catch (error) {
    return manual(`The page could not be read (${axios.isAxiosError(error) && error.response ? `HTTP ${error.response.status}` : errorMessage(error)}). Copy the details in yourself.`);
  }
}
