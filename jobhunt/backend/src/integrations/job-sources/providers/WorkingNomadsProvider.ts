import { getData } from "../http.js";
import type { JobSourceProvider } from "../interfaces/JobSourceProvider.js";

interface NomadJob { url: string; title: string; description?: string; company_name: string; tags?: string; location?: string; pub_date: string }

export const WorkingNomadsProvider: JobSourceProvider = {
  id: "workingnomads",
  name: "Working Nomads",
  integrationType: "PUBLIC_FEED",
  homepage: "https://www.workingnomads.com",
  description: "Public JSON feed of curated remote jobs. No key needed.",
  coverage: "Remote jobs, worldwide",
  limitation: "The public feed holds only a few dozen current jobs.",
  unavailableReason: () => null,
  async *search({ signal }) {
    const data = await getData<NomadJob[]>("https://www.workingnomads.com/api/exposed_jobs/", { signal, cacheMs: 30 * 60_000 });
    yield {
      fetched: data.length,
      jobs: data.map((j) => ({
        externalId: j.url.match(/\/(\d+)\/?$/)?.[1] ?? j.url, url: j.url, title: j.title, company: j.company_name, location: j.location,
        workMode: "remote", eligibility: j.location ? [j.location] : null, descriptionHtml: j.description, skills: j.tags?.split(","), postedAt: j.pub_date,
      })),
    };
    return { limitation: `The public feed currently holds ${data.length} listings in total.` };
  },
};
