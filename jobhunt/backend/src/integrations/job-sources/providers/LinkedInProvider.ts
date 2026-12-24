import { coverDays, manualProvider } from "./manual.js";

const JOB_TYPE: Record<string, string> = { FULL_TIME: "F", PART_TIME: "P", CONTRACT: "C", TEMPORARY: "T", INTERNSHIP: "I" };
/** LinkedIn's experience filter: 2 entry, 3 associate, 4 mid-senior, 5 director. */
const level = (years: number) => (years < 2 ? "2" : years < 4 ? "3,4" : "4");

export const LinkedInProvider = manualProvider({
  id: "linkedin",
  name: "LinkedIn Jobs",
  homepage: "https://www.linkedin.com/jobs/",
  description: "Opens LinkedIn's own job search with your filters set.",
  coverage: "Worldwide",
  reason: "LinkedIn has no public job search API and its terms forbid automated collection. Open the link and import the jobs you want.",
  buildLinks({ query, country, city, remote, days, employmentType, experienceYears, company }) {
    const params = new URLSearchParams({ keywords: [query.replace("/", " OR "), company].filter(Boolean).join(" "), location: [city, country].filter(Boolean).join(", ") || "Worldwide", sortBy: "DD" });
    const window = coverDays(days, [1, 7, 30]);
    if (window) params.set("f_TPR", `r${window * 86400}`);
    if (remote) params.set("f_WT", "2");
    if (employmentType && JOB_TYPE[employmentType]) params.set("f_JT", JOB_TYPE[employmentType]);
    if (experienceYears != null) params.set("f_E", level(experienceYears));
    return [{ label: "LinkedIn", url: `https://www.linkedin.com/jobs/search/?${params}` }];
  },
});
