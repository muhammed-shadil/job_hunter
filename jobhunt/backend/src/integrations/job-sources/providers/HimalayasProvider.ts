import { parseDate } from "../../../utils/dates.js";
import { getData, sleep } from "../http.js";
import type { JobSourceProvider } from "../interfaces/JobSourceProvider.js";

interface HimalayasJob {
  title: string; companyName: string; employmentType?: string; minSalary?: number | null; maxSalary?: number | null; salaryPeriod?: string;
  currency?: string | null; seniority?: string[]; locationRestrictions?: string[]; categories?: string[]; description?: string;
  pubDate: number; applicationLink: string; guid: string;
}
const MAX_PAGES = 250;

export const HimalayasProvider: JobSourceProvider = {
  id: "himalayas",
  name: "Himalayas",
  integrationType: "API",
  homepage: "https://himalayas.app",
  description: "Official public API over 100,000+ remote jobs with keyword search. No key needed.",
  coverage: "Remote jobs, worldwide, with country eligibility",
  limitation: "20 results per page, so a first historical search on broad keywords takes several minutes.",
  unavailableReason: () => null,
  async *search({ terms, from, signal }) {
    const errors: string[] = [];
    for (const term of terms) {
      // Sorting is only approximately by date, so require two consecutive pages that are entirely too old.
      let stalePages = 0;
      let page = 1;
      for (; page <= MAX_PAGES && stalePages < 2; page++) {
        const { jobs = [] } = await getData<{ jobs: HimalayasJob[] }>("https://himalayas.app/jobs/api/search", {
          params: { q: term, sort: "recent", page }, signal,
        });
        if (!jobs.length) break;
        yield {
          fetched: jobs.length,
          jobs: jobs.map((j) => ({
            externalId: j.guid, url: j.applicationLink, title: j.title, company: j.companyName,
            location: j.locationRestrictions?.length ? j.locationRestrictions.join(", ") : "Worldwide", workMode: "remote",
            eligibility: j.locationRestrictions ?? null, employmentType: j.employmentType, experience: j.seniority?.join(", "),
            salaryMin: j.minSalary, salaryMax: j.maxSalary, salaryCurrency: j.currency, salaryPeriod: j.salaryPeriod,
            descriptionHtml: j.description, skills: j.categories, postedAt: j.pubDate,
          })),
        };
        stalePages = jobs.every((j) => (parseDate(j.pubDate) ?? new Date()) < from) ? stalePages + 1 : 0;
        await sleep(900, signal);
      }
      if (page > MAX_PAGES) errors.push(`"${term}" has more than ${MAX_PAGES} pages; use more specific keywords`);
    }
    return { errors };
  },
};
