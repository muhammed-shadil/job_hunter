import { getSecret } from "../../../config/secrets.js";
import { DAY_MS, dayjs } from "../../../utils/dates.js";
import { getData, sleep } from "../http.js";
import type { JobSourceProvider, LinkRequest, RawJob, SearchLink } from "../interfaces/JobSourceProvider.js";
import { canonicalizeUrl } from "../normalizers/JobNormalizer.js";

const SUNSET = Date.UTC(2027, 0, 1);
const SITES: [string, string][] = [
  ["LinkedIn", "linkedin.com/jobs/view"], ["Indeed", "indeed.com/viewjob"], ["Naukri", "naukri.com/job-listings"],
  ["Greenhouse", "greenhouse.io"], ["Lever", "jobs.lever.co"], ["Ashby", "jobs.ashbyhq.com"], ["Wellfound", "wellfound.com/jobs"],
];
const isoDay = (d: Date) => dayjs(d).format("YYYY-MM-DD");

export function googleQuery(request: Pick<LinkRequest, "query" | "country" | "city" | "remote" | "company">, from: Date, site?: string): string {
  const title = request.query.split("/").map((q) => `"${q.trim()}"`).join(" OR ");
  return [
    site ? `site:${site}` : "", title.includes(" OR ") ? `(${title})` : title, request.company ? `"${request.company}"` : "", request.remote ? "remote" : "",
    request.city || request.country || "", site ? "" : "jobs", `after:${isoDay(from)}`,
  ].filter(Boolean).join(" ");
}

interface CseItem { title: string; link: string; snippet?: string }

/** Search results carry a page title, not structured data. Only LinkedIn's fixed pattern is taken apart. */
export function fromSearchResult(item: CseItem): RawJob | null {
  const linkedIn = item.title.match(/^(.+?) hiring (.+?) in (.+?)(?: \| LinkedIn)?$/);
  let externalId: string;
  try { externalId = canonicalizeUrl(item.link); } catch { return null; }
  return {
    externalId, url: item.link, descriptionHtml: item.snippet,
    title: linkedIn ? linkedIn[2] : item.title.replace(/\s*[|–-]\s*(LinkedIn|Indeed(\.com)?|Naukri\.com|Lever|Greenhouse).*$/i, ""),
    company: linkedIn ? linkedIn[1] : "", location: linkedIn ? linkedIn[3] : null,
  };
}

export const GoogleSearchProvider: JobSourceProvider = {
  id: "google",
  name: "Google Search",
  integrationType: "GOOGLE_INDEX",
  homepage: "https://www.google.com",
  description: "Pre-filled Google searches across job sites. Automated only with an existing Custom Search JSON API key.",
  coverage: "Anything Google has indexed",
  limitation: "Google closed the Custom Search JSON API to new customers and shuts it down on 1 January 2027. After that, use the search links and import what you find.",
  credentials: [{ key: "GOOGLE_API_KEY", label: "API key" }, { key: "GOOGLE_CSE_ID", label: "Search engine ID (cx)" }],
  credentialsHelp: "Only useful if you already have a working Custom Search JSON API key from before the closure. New Google projects are refused.",
  unavailableReason: () =>
    Date.now() >= SUNSET ? "Google shut down the Custom Search JSON API on 1 January 2027. Search links still work."
      : getSecret("GOOGLE_API_KEY") && getSecret("GOOGLE_CSE_ID") ? null : "No Custom Search key. Use the search links instead.",
  async *search({ queries, from, countries, signal }) {
    const places = countries.length ? countries : [undefined];
    let capped = false;
    for (const query of queries)
      for (const country of places)
        for (let start = 1; start <= 91; start += 10) {
          const data = await getData<{ items?: CseItem[]; queries?: { nextPage?: unknown[] } }>("https://www.googleapis.com/customsearch/v1", {
            params: { key: getSecret("GOOGLE_API_KEY"), cx: getSecret("GOOGLE_CSE_ID"), q: googleQuery({ query, country, remote: false }, from), start, dateRestrict: `d${Math.ceil((Date.now() - from.getTime()) / DAY_MS)}` },
            signal,
          });
          const items = data.items ?? [];
          yield { fetched: items.length, jobs: items.map(fromSearchResult).filter((j) => j !== null) };
          if (!data.queries?.nextPage) break;
          if (start === 91) capped = true;
          await sleep(300, signal);
        }
    return { limitation: `Google results do not state posting dates.${capped ? " Google returns at most 100 results per query." : ""}` };
  },
  buildLinks(request) {
    const from = new Date(Date.now() - request.days * DAY_MS);
    const link = (label: string, site?: string): SearchLink => ({ label, url: `https://www.google.com/search?${new URLSearchParams({ q: googleQuery(request, from, site) })}` });
    return [link("All of Google"), ...SITES.map(([label, site]) => link(label, site))];
  },
};
