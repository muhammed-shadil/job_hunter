import { slugify } from "../../../utils/text.js";
import { coverDays, manualProvider } from "./manual.js";

export const NaukriProvider = manualProvider({
  id: "naukri",
  name: "Naukri",
  homepage: "https://www.naukri.com",
  description: "Opens Naukri search with role, city, experience and freshness set.",
  coverage: "India",
  reason: "Naukri offers no public job search API and blocks automated access. Open the link and import the jobs you want.",
  buildLinks({ query, country, city, remote, days, experienceYears, company }) {
    if (country && country !== "India") return [];
    const text = [query.replace("/", " "), company].filter(Boolean).join(" ");
    const params = new URLSearchParams({ k: text });
    if (city) params.set("l", city);
    if (experienceYears != null) params.set("experience", String(Math.floor(experienceYears)));
    const window = coverDays(days, [1, 3, 7, 15, 30]);
    if (window) params.set("jobAge", String(window));
    if (remote) params.set("wfhType", "2");
    return [{ label: "Naukri", url: `https://www.naukri.com/${slugify(text)}-jobs${city ? `-in-${slugify(city)}` : ""}?${params}` }];
  },
});
