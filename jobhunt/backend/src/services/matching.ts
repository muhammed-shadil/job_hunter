import { fold, uniq } from "../utils/text.js";
import { placesInclude } from "../utils/locations.js";

/** Collapses spelling variants so "Full-Stack", "full stack" and "fullstack" are one token. */
function tokens(text: string): string[] {
  return fold(text)
    .replace(/full[\s-]*stack/g, "fullstack")
    .replace(/front[\s-]*end/g, "frontend")
    .replace(/back[\s-]*end/g, "backend")
    .replace(/(cross|multi)[\s-]*platform/g, "crossplatform")
    .replace(/react[\s-]*native/g, "reactnative")
    .replace(/\b(react|node|vue|next|nest)\.?js\b/g, "$1")
    .replace(/\bdev\s?ops\b/g, "devops")
    .replace(/\bgolang\b/g, "go")
    .replace(/\b(applications?|apps)\b/g, "app")
    .replace(/\bsr\b\.?/g, "senior")
    .replace(/\bjr\b\.?/g, "junior")
    .split(/[^a-z0-9+#.]+/)
    .map((t) => t.replace(/^\.(?!net)|\.+$/g, ""))
    .filter(Boolean);
}

const ROLE = /^(developer|engineer|programmer|dev|coder|swe|sde|architect|lead|\w*entwickler(in)?|\w*engineering|developpeu[rs]e?|desarrollador(a|es)?|desenvolvedor(a|es)?|desenvolvimento|programador(a)?|sviluppatore|ontwikkelaar|utvecklare|udvikler|programista)$/;
const QUERY_ROLE = /^(developer|engineer|programmer|dev)$/;
const GENERIC = new Set(["app", "software"]);
const LEVELS: Record<string, RegExp> = {
  senior: /^(senior|lead|staff|principal|expert)$/,
  junior: /^(junior|entry|graduate|trainee|associate|intern)$/,
  lead: /^(lead|principal|head)$/,
  staff: /^(staff|principal)$/,
  principal: /^principal$/,
};
/** A title naming one of these is relevant even without a word like "developer". */
const SPECIFIC = new Set(["flutter", "reactnative", "kotlin", "django", "laravel", "angular", "mern"]);

interface CompiledQuery {
  text: string;
  /** Alternatives ("Android/iOS"); each is a set of tokens that must all be present. */
  groups: string[][];
  needsRole: boolean;
  level: RegExp | null;
}

export function compileQuery(text: string): CompiledQuery {
  const words = tokens(text.replace(/\//g, " / "));
  const level = words.map((w) => LEVELS[w]).find(Boolean) ?? null;
  const core = (part: string) => {
    const kept = tokens(part).filter((t) => !QUERY_ROLE.test(t) && !LEVELS[t]);
    const specific = kept.filter((t) => !GENERIC.has(t));
    return specific.length ? specific : kept;
  };
  const parts = text.split("/");
  const groups = parts.map(core).filter((g) => g.length);
  const needsRole = words.some((w) => QUERY_ROLE.test(w)) && !groups.every((g) => g.some((t) => SPECIFIC.has(t)));
  return { text, groups, needsRole, level };
}

function matchesTitle(q: CompiledQuery, title: Set<string>, description: Set<string> | null) {
  if (q.level && ![...title].some((t) => q.level!.test(t))) return false;
  const hasRole = [...title].some((t) => ROLE.test(t));
  if (!q.groups.length) return hasRole;
  if (q.groups.some((g) => g.every((t) => title.has(t)))) return hasRole || !q.needsRole;
  return Boolean(description && hasRole && q.groups.some((g) => g.every((t) => title.has(t) || description.has(t))));
}

export interface Matcher {
  queries: CompiledQuery[];
  excludes: string[];
  useDescription: boolean;
}

export const createMatcher = (queries: string[], excludes: string[], useDescription: boolean): Matcher => ({
  queries: queries.map(compileQuery),
  excludes: excludes.map((e) => tokens(e).join(" ")).filter(Boolean),
  useDescription,
});

/** Returns the first query this job satisfies, or null. */
export function matchJob(matcher: Matcher, title: string, description?: string | null): string | null {
  const list = tokens(title);
  const joined = ` ${list.join(" ")} `;
  if (matcher.excludes.some((e) => joined.includes(` ${e} `))) return null;
  const titleSet = new Set(list);
  const descSet = matcher.useDescription && description ? new Set(tokens(description)) : null;
  return matcher.queries.find((q) => matchesTitle(q, titleSet, descSet))?.text ?? null;
}

/**
 * The words worth sending to a keyword API: "Flutter Developer" -> "Flutter".
 * Terms already covered by a broader one ("Flutter Mobile") are dropped to save requests.
 */
export function coreTerms(queries: string[]): string[] {
  const terms = uniq(
    queries.flatMap((q) =>
      q.split("/").map((part) => {
        const words = part.trim().split(/\s+/);
        const kept = words.filter((w) => !/^(developer|engineer|programmer|dev|senior|sr\.?|junior|jr\.?|lead|staff|principal)$/i.test(w));
        const specific = kept.filter((w) => !/^(app|apps|application|applications|software)$/i.test(w));
        return (specific.length ? specific : kept.length ? kept : words).join(" ").toLowerCase();
      }),
    ),
  ).filter((t) => t.length > 1);
  return terms.filter((t) => !terms.some((o) => o !== t && o.split(" ").every((w) => t.split(" ").includes(w))));
}

export interface LocationFilter {
  countries: string[];
  workModes: string[];
  employmentTypes: string[];
}

/** Unknown values pass: hiding a job because the source left a field out would lose real matches. */
export function passesFilters(
  job: { workMode: string; country: string | null; remoteEligibility: string[] | null; employmentType: string | null },
  f: LocationFilter,
): boolean {
  if (job.workMode !== "UNKNOWN" && f.workModes.length && !f.workModes.includes(job.workMode)) return false;
  if (job.employmentType && f.employmentTypes.length && !f.employmentTypes.includes(job.employmentType)) return false;
  if (!f.countries.length) return true;
  if (job.workMode === "REMOTE") {
    if (!job.remoteEligibility?.length) return true;
    return f.countries.some((c) => placesInclude(job.remoteEligibility!, c));
  }
  return !job.country || f.countries.includes(job.country);
}
