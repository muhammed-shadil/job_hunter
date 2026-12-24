import { getData } from "../http.js";
import type { JobSourceProvider } from "../interfaces/JobSourceProvider.js";

interface RemotiveJob {
  id: number; url: string; title: string; company_name: string; tags?: string[]; job_type?: string;
  publication_date: string; candidate_required_location?: string; salary?: string; description?: string;
}

export const RemotiveProvider: JobSourceProvider = {
  id: "remotive",
  name: "Remotive",
  integrationType: "API",
  homepage: "https://remotive.com",
  description: "Official public API for remote jobs. No key needed.",
  coverage: "Remote jobs, worldwide",
  limitation: "The free API exposes only a small set of current listings, delayed by 24 hours. Remotive asks for at most 4 requests a day.",
  unavailableReason: () => null,
  async *search({ signal }) {
    const data = await getData<{ jobs: RemotiveJob[] }>("https://remotive.com/api/remote-jobs", { signal, cacheMs: 6 * 3600_000 });
    yield {
      fetched: data.jobs.length,
      jobs: data.jobs.map((j) => ({
        externalId: String(j.id), url: j.url, title: j.title, company: j.company_name,
        location: j.candidate_required_location, workMode: "remote",
        eligibility: j.candidate_required_location ? [j.candidate_required_location] : null,
        employmentType: j.job_type, salaryText: j.salary, descriptionHtml: j.description, skills: j.tags, postedAt: j.publication_date,
      })),
    };
    return { limitation: `Remotive's free API currently exposes ${data.jobs.length} listings in total.` };
  },
};
