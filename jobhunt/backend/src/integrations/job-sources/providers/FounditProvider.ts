import { manualProvider } from "./manual.js";

const SITES: Record<string, string> = { India: "www.foundit.in", Singapore: "www.foundit.sg", Malaysia: "www.foundit.my", Philippines: "www.foundit.com.ph", Indonesia: "www.foundit.id", "United Arab Emirates": "www.founditgulf.com" };

export const FounditProvider = manualProvider({
  id: "foundit",
  name: "Foundit",
  homepage: "https://www.foundit.in",
  description: "Opens Foundit (formerly Monster) search for the selected country.",
  coverage: "India, Singapore, Malaysia, Philippines, Indonesia, Gulf",
  reason: "Foundit offers no public job search API. Open the link and import the jobs you want.",
  buildLinks({ query, country, city, remote, days, experienceYears, company }) {
    const host = SITES[country ?? "India"];
    if (!host) return [];
    const params = new URLSearchParams({ query: [query.replace("/", " "), company].filter(Boolean).join(" "), locations: remote ? "Remote" : city ?? country ?? "India", sort: "1", jobFreshness: String(Math.min(days, 30)) });
    if (experienceYears != null) params.set("experienceRanges", `${Math.floor(experienceYears)}~${Math.floor(experienceYears)}`);
    return [{ label: `Foundit ${country ?? "India"}`, url: `https://${host}/srp/results?${params}` }];
  },
});
