import { getData, sleep } from "../http.js";
import type { JobSourceProvider } from "../interfaces/JobSourceProvider.js";

interface JobicyJob {
  id: number; url: string; jobTitle: string; companyName: string; jobType?: string[]; jobGeo?: string; jobLevel?: string;
  jobDescription?: string; jobExcerpt?: string; pubDate: string; salaryMin?: number; salaryMax?: number; salaryCurrency?: string; salaryPeriod?: string;
}

export const JobicyProvider: JobSourceProvider = {
  id: "jobicy",
  name: "Jobicy",
  integrationType: "API",
  homepage: "https://jobicy.com",
  description: "Official public API for remote jobs with keyword search. No key needed.",
  coverage: "Remote jobs, worldwide",
  limitation: "The public API only returns jobs published in the last 7 days, so older history is not available.",
  unavailableReason: () => null,
  async *search({ terms, from, signal }) {
    // The tag parameter takes comma-separated alternatives, up to 140 characters.
    const groups: string[] = [];
    for (const term of terms) {
      const last = groups.length - 1;
      if (last >= 0 && `${groups[last]},${term}`.length <= 140) groups[last] += `,${term}`;
      else groups.push(term.slice(0, 140));
    }
    for (const tag of groups) {
      let cursor: string | undefined;
      do {
        const data = await getData<{ jobs?: JobicyJob[]; nextCursor?: string | null; hasMore?: boolean }>("https://jobicy.com/api/jobs", {
          params: { count: 100, tag, cursor }, signal,
        });
        const jobs = data.jobs ?? [];
        yield {
          fetched: jobs.length,
          jobs: jobs.map((j) => ({
            externalId: String(j.id), url: j.url, title: j.jobTitle, company: j.companyName, location: j.jobGeo, workMode: "remote",
            eligibility: j.jobGeo ? [j.jobGeo] : null, employmentType: j.jobType?.join(", "), experience: j.jobLevel && j.jobLevel !== "Any" ? j.jobLevel : null,
            descriptionHtml: j.jobDescription ?? j.jobExcerpt, salaryMin: j.salaryMin, salaryMax: j.salaryMax, salaryCurrency: j.salaryCurrency,
            salaryPeriod: j.salaryPeriod, postedAt: j.pubDate,
          })),
        };
        cursor = data.hasMore && jobs.length ? data.nextCursor ?? undefined : undefined;
        if (cursor) await sleep(1000, signal);
      } while (cursor);
    }
    return Date.now() - from.getTime() > 7.5 * 86_400_000 ? { limitation: "Jobicy only returns jobs from the last 7 days." } : {};
  },
};
