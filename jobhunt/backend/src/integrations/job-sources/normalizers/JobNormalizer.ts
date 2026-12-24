import { parseDate } from "../../../utils/dates.js";
import { countryFromCode, parseLocation, WORLDWIDE } from "../../../utils/locations.js";
import { decodeEntities, fold, htmlToText, uniq } from "../../../utils/text.js";
import type { RawJob } from "../interfaces/JobSourceProvider.js";

export interface NormalizedJob {
  externalId: string;
  url: string;
  canonicalUrl: string;
  title: string;
  normalizedTitle: string;
  company: string;
  normalizedCompany: string;
  companyWebsite: string | null;
  locationText: string | null;
  locationKey: string;
  country: string | null;
  region: string | null;
  city: string | null;
  workMode: string;
  remoteEligibility: string[] | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  salaryText: string | null;
  employmentType: string | null;
  experience: string | null;
  description: string | null;
  skills: string[];
  postedAt: Date | null;
  sourceUpdatedAt: Date | null;
}

const TRACKING = /^(utm_\w+|ref|refid|referrer|source|src|trk|trackingid|gclid|fbclid|gh_src|lever-source(\[\])?|from|position|pagenum|originalsubdomain|sid|xp|px)$/i;

export function canonicalizeUrl(input: string): string {
  const url = new URL(input.trim());
  if (!/^https?:$/.test(url.protocol)) throw new Error("Only http and https links are supported");
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const linkedin = /(^|\.)linkedin\.com$/.test(host) && (url.pathname.match(/\/jobs\/view\/(?:.*-)?(\d{6,})/)?.[1] ?? url.searchParams.get("currentJobId"));
  if (linkedin) return `https://linkedin.com/jobs/view/${linkedin}`;
  const jk = /(^|\.)indeed\.[a-z.]+$/.test(host) && (url.searchParams.get("jk") ?? url.searchParams.get("vjk"));
  if (jk) return `https://${host}/viewjob?jk=${jk}`;
  const params = [...url.searchParams].filter(([k]) => !TRACKING.test(k)).sort(([a], [b]) => a.localeCompare(b));
  const query = params.length ? `?${new URLSearchParams(params)}` : "";
  return `https://${host}${url.pathname.replace(/\/+$/, "")}${query}`;
}

export const normalizeTitle = (title: string) =>
  fold(title)
    .replace(/[([]\s*(?:all genders|gn|[mwfdxi](?:\s*[/|,]\s*[mwfdxi*])+)\s*[)\]]/g, " ")
    .replace(/\b(sr)\b\.?/g, "senior")
    .replace(/\b(jr)\b\.?/g, "junior")
    .replace(/full[\s-]stack/g, "fullstack")
    .replace(/[^a-z0-9+#.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const normalizeCompany = (company: string) =>
  fold(company)
    .replace(/[^a-z0-9&+ ]+/g, " ")
    .replace(/\b(inc|llc|ltd|limited|gmbh|corp|corporation|co|pvt|private|plc|ag|sa|bv|ab|oy|srl|pte|pty|technologies pvt)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const EMPLOYMENT: [RegExp, string][] = [
  [/intern(ship)?\b|praktik|working student|werkstudent/i, "INTERNSHIP"],
  [/part[\s_-]?time|teilzeit/i, "PART_TIME"],
  [/contract|freelance|b2b/i, "CONTRACT"],
  [/temp/i, "TEMPORARY"],
  [/full[\s_-]?time|permanent|regular|vollzeit|fulltime/i, "FULL_TIME"],
];
export const normalizeEmployment = (value?: string | null) => (value ? EMPLOYMENT.find(([re]) => re.test(value))?.[1] ?? null : null);

export function normalizeWorkMode(value?: string | null): string {
  if (!value) return "UNKNOWN";
  if (/hybrid/i.test(value)) return "HYBRID";
  if (/remote|telecommute/i.test(value)) return "REMOTE";
  if (/on[\s_-]?site|in[\s-]?office/i.test(value)) return "ONSITE";
  return "UNKNOWN";
}

const positive = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null);
const cleanLine = (text: string) => decodeEntities(text).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

export function normalizeJob(raw: RawJob): NormalizedJob | null {
  const title = cleanLine(raw.title ?? "").slice(0, 300);
  const company = cleanLine(raw.company ?? "").slice(0, 200);
  if (!title || !raw.url || !raw.externalId) return null;
  let canonicalUrl: string;
  try {
    canonicalUrl = canonicalizeUrl(raw.url);
  } catch {
    return null;
  }

  const locationText = raw.location ? cleanLine(raw.location).slice(0, 300) : null;
  const loc = parseLocation(locationText);
  // The source's explicit mode wins; otherwise only an explicit word in the location counts.
  let workMode = normalizeWorkMode(raw.workMode);
  if (workMode === "UNKNOWN") workMode = normalizeWorkMode(locationText);

  let eligibility: string[] | null = null;
  if (workMode === "REMOTE") {
    const places = raw.eligibility ? uniq(raw.eligibility.flatMap((e) => parseLocation(e).places)) : loc.places;
    eligibility = raw.eligibility && raw.eligibility.length === 0 ? [WORLDWIDE] : places.length ? places : null;
  }
  const country = countryFromCode(raw.countryCode) ?? loc.country ?? (eligibility?.length === 1 && eligibility[0] !== WORLDWIDE ? parseLocation(eligibility[0]).country : null);

  // Only identical places may be merged across sources, so this key is deliberately strict.
  const locationKey =
    workMode === "REMOTE"
      ? `remote:${[...(eligibility ?? [fold(locationText ?? "")])].sort().join("+").toLowerCase()}`
      : loc.city || country ? fold([loc.city ?? "", country ?? ""].join(",")) : `raw:${fold(locationText ?? "")}`;

  const min = positive(raw.salaryMin);
  const max = positive(raw.salaryMax);
  return {
    externalId: String(raw.externalId),
    url: raw.url.trim(),
    canonicalUrl,
    title,
    normalizedTitle: normalizeTitle(title),
    company: company || "Company not stated",
    normalizedCompany: normalizeCompany(company),
    companyWebsite: raw.companyWebsite && /^https?:\/\//i.test(raw.companyWebsite) ? raw.companyWebsite : null,
    locationText,
    locationKey,
    country,
    region: loc.region,
    city: loc.city,
    workMode,
    remoteEligibility: eligibility,
    salaryMin: min,
    salaryMax: max,
    salaryCurrency: min || max ? raw.salaryCurrency ?? null : null,
    salaryPeriod: min || max ? raw.salaryPeriod ?? null : null,
    salaryText: raw.salaryText?.trim().slice(0, 200) || null,
    employmentType: normalizeEmployment(raw.employmentType),
    experience: raw.experience?.trim().slice(0, 200) || null,
    description: htmlToText(raw.descriptionHtml)?.slice(0, 60_000) ?? null,
    skills: uniq((raw.skills ?? []).map((s) => cleanLine(String(s)).replace(/-/g, " ")).filter(Boolean)).slice(0, 40),
    postedAt: parseDate(raw.postedAt),
    sourceUpdatedAt: parseDate(raw.sourceUpdatedAt),
  };
}
