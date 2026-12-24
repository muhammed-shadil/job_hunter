import { countryCode } from "../../../utils/locations.js";
import { coverDays, manualProvider } from "./manual.js";

const DOMAIN: Record<string, string> = { US: "www", GB: "uk" };
const SUPPORTED = new Set("IN US GB CA DE NL AE AU SG IE FR ES IT PL SE CH AT BE NZ ZA MX BR JP MY PH ID QA SA KW BH OM".split(" "));
const JOB_TYPE: Record<string, string> = { FULL_TIME: "fulltime", PART_TIME: "parttime", CONTRACT: "contract", TEMPORARY: "temporary", INTERNSHIP: "internship" };

export const IndeedProvider = manualProvider({
  id: "indeed",
  name: "Indeed",
  homepage: "https://www.indeed.com",
  description: "Opens the Indeed site for each country with your filters set.",
  coverage: "Worldwide, one site per country",
  reason: "Indeed retired its public job search API and blocks automated access. Open the link and import the jobs you want.",
  buildLinks({ query, country, city, remote, days, employmentType, company }) {
    const code = country ? countryCode(country) : "US";
    if (!code || !SUPPORTED.has(code)) return [];
    const params = new URLSearchParams({ q: [query.replace("/", " or "), company && `company:"${company}"`].filter(Boolean).join(" "), l: remote ? "Remote" : city ?? "", sort: "date" });
    const window = coverDays(days, [1, 3, 7, 14]);
    if (window) params.set("fromage", String(window));
    if (employmentType && JOB_TYPE[employmentType]) params.set("jt", JOB_TYPE[employmentType]);
    return [{ label: `Indeed ${country ?? "United States"}`, url: `https://${DOMAIN[code] ?? code.toLowerCase()}.indeed.com/jobs?${params}` }];
  },
});
