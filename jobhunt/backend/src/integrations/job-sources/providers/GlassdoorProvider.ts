import { coverDays, manualProvider } from "./manual.js";

const SITES: Record<string, string> = { India: "www.glassdoor.co.in", "United Kingdom": "www.glassdoor.co.uk", Canada: "www.glassdoor.ca", Germany: "www.glassdoor.de", Netherlands: "www.glassdoor.nl", Australia: "www.glassdoor.com.au", Singapore: "www.glassdoor.sg", Ireland: "www.glassdoor.ie" };

export const GlassdoorProvider = manualProvider({
  id: "glassdoor",
  name: "Glassdoor",
  homepage: "https://www.glassdoor.com/Job/",
  description: "Opens Glassdoor job search for the selected country.",
  coverage: "Worldwide, one site per country",
  reason: "Glassdoor closed its public API and blocks automated access. You may need to sign in and set the city yourself.",
  buildLinks({ query, country, remote, days, company }) {
    const params = new URLSearchParams({ "sc.keyword": [query.replace("/", " "), company].filter(Boolean).join(" "), sortBy: "date_desc" });
    const window = coverDays(days, [1, 3, 7, 14, 30]);
    if (window) params.set("fromAge", String(window));
    if (remote) params.set("remoteWorkType", "1");
    return [{ label: `Glassdoor ${country && SITES[country] ? country : "(global)"}`, url: `https://${SITES[country ?? ""] ?? "www.glassdoor.com"}/Job/jobs.htm?${params}` }];
  },
});
