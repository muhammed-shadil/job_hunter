import { XMLParser } from "fast-xml-parser";
import { countryFromCode } from "../../../utils/locations.js";
import { errorMessage } from "../../../utils/errors.js";
import { getData } from "../http.js";
import type { JobSourceProvider, RawJob } from "../interfaces/JobSourceProvider.js";

const FEEDS = ["remote-jobs", ...["full-stack-programming", "front-end-programming", "back-end-programming", "devops-sysadmin"].map((c) => `categories/remote-${c}-jobs`)];
const parser = new XMLParser({ ignoreAttributes: true, processEntities: { enabled: true, maxTotalExpansions: 1_000_000, maxExpandedLength: 50_000_000 } as never, htmlEntities: false });

/** The feed lists countries with flag emoji; a flag encodes its ISO code exactly. */
export const countriesFromFlags = (text: string) =>
  [...text.matchAll(/[\u{1F1E6}-\u{1F1FF}]{2}/gu)]
    .map(([flag]) => countryFromCode([...flag].map((ch) => String.fromCharCode(ch.codePointAt(0)! - 0x1f1e6 + 65)).join("")))
    .filter((name): name is string => name !== null);

interface RssItem { title: unknown; region?: string; country?: string; state?: string; type?: string; skills?: string; description?: string; pubDate?: string; guid?: unknown; link: string }

export function parseWwrFeed(xml: string): RawJob[] {
  const items = parser.parse(xml)?.rss?.channel?.item ?? [];
  return (Array.isArray(items) ? items : [items]).map((item: RssItem) => {
    const heading = String(item.title);
    const split = heading.indexOf(": ");
    const listed = countriesFromFlags(String(item.country ?? ""));
    const region = item.region ? String(item.region) : null;
    return {
      externalId: String(item.link).split("?")[0], url: String(item.link),
      company: split > 0 ? heading.slice(0, split) : "", title: split > 0 ? heading.slice(split + 2) : heading,
      location: region ?? (listed.length ? listed.slice(0, 10).join(", ") : null), workMode: "remote",
      // A country list narrows "Anywhere in the World", so it takes precedence.
      eligibility: listed.length ? listed : region ? [region] : null,
      employmentType: item.type ? String(item.type) : null, skills: item.skills ? String(item.skills).split(",").map((s) => s.trim()) : [],
      descriptionHtml: item.description, postedAt: item.pubDate,
    };
  });
}

export const WeWorkRemotelyProvider: JobSourceProvider = {
  id: "weworkremotely",
  name: "We Work Remotely",
  integrationType: "PUBLIC_FEED",
  homepage: "https://weworkremotely.com",
  description: "Official public RSS feeds. No key needed.",
  coverage: "Remote jobs, worldwide, with country eligibility",
  limitation: "RSS holds currently featured listings only and has no search or history.",
  unavailableReason: () => null,
  async *search({ signal }) {
    const errors: string[] = [];
    const seen = new Set<string>();
    for (const feed of FEEDS) {
      try {
        const xml = await getData<string>(`https://weworkremotely.com/${feed}.rss`, { signal, cacheMs: 30 * 60_000 });
        const jobs = parseWwrFeed(xml).filter((j) => !seen.has(j.externalId) && seen.add(j.externalId));
        yield { fetched: jobs.length, jobs };
      } catch (error) {
        errors.push(`${feed}: ${errorMessage(error)}`);
      }
    }
    return { errors };
  },
};
