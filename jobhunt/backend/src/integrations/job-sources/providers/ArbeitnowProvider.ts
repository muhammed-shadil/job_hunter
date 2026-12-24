import { parseDate } from "../../../utils/dates.js";
import { getData, sleep } from "../http.js";
import type { JobSourceProvider } from "../interfaces/JobSourceProvider.js";
import { feedDepthNote } from "./shared.js";

interface ArbeitnowJob {
  slug: string; company_name: string; title: string; description: string; remote: boolean; url: string;
  tags: string[]; job_types: string[]; location: string; created_at: number;
}
const MAX_PAGES = 100;

export const ArbeitnowProvider: JobSourceProvider = {
  id: "arbeitnow",
  name: "Arbeitnow",
  integrationType: "API",
  homepage: "https://www.arbeitnow.com",
  description: "Official public API, updated hourly. No key needed.",
  coverage: "Mostly Germany and Europe, on-site and remote",
  limitation: "The feed has no keyword search and usually reaches back one to two weeks.",
  unavailableReason: () => null,
  async *search({ from, signal }) {
    let oldest: Date | null = null;
    for (let page = 1; page <= MAX_PAGES; page++) {
      const { data } = await getData<{ data: ArbeitnowJob[] }>("https://www.arbeitnow.com/api/job-board-api", { params: { page }, signal });
      if (!data?.length) return { limitation: feedDepthNote("Arbeitnow", oldest, from) };
      yield {
        fetched: data.length,
        jobs: data.map((j) => ({
          externalId: j.slug, url: j.url, title: j.title, company: j.company_name, location: j.location,
          workMode: j.remote ? "remote" : null, employmentType: j.job_types?.join(", "), descriptionHtml: j.description,
          skills: j.tags, postedAt: j.created_at,
        })),
      };
      const dates = data.map((j) => parseDate(j.created_at)).filter((d) => d !== null);
      const newest = dates.reduce<Date | null>((a, b) => (a && a > b ? a : b), null);
      oldest = dates.reduce<Date | null>((a, b) => (a && a < b ? a : b), oldest);
      if (newest && newest < from) return {};
      await sleep(700, signal);
    }
    return { errors: [`Stopped after ${MAX_PAGES} pages`] };
  },
};
