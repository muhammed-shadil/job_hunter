import { getData } from "../http.js";
import type { JobSourceProvider } from "../interfaces/JobSourceProvider.js";
import { feedDepthNote } from "./shared.js";
import { parseDate } from "../../../utils/dates.js";

interface RemoteOkJob {
  id?: string; url: string; position: string; company: string; tags?: string[]; description?: string; location?: string;
  date: string; salary_min?: number; salary_max?: number;
}

/** Remote OK double-encodes UTF-8 in some fields ("worldâ€™s"). Undo it only when it decodes cleanly. */
export function repairEncoding(text: string | undefined): string {
  if (!text || !/[\u00c2-\u00f4][\u0080-\u00bf]/.test(text)) return text ?? "";
  return text.replace(/[\u00c2-\u00f4][\u0080-\u00bf]+/g, (run) => {
    const fixed = Buffer.from(run, "latin1").toString("utf8");
    return fixed.includes("\ufffd") ? run : fixed;
  });
}

export const RemoteOkProvider: JobSourceProvider = {
  id: "remoteok",
  name: "Remote OK",
  integrationType: "PUBLIC_FEED",
  homepage: "https://remoteok.com",
  description: "Public JSON feed of remote jobs. No key needed.",
  coverage: "Remote jobs, worldwide",
  limitation: "The feed holds about the 100 most recent jobs (a few days).",
  unavailableReason: () => null,
  async *search({ from, signal }) {
    const data = await getData<RemoteOkJob[]>("https://remoteok.com/api", { signal, cacheMs: 30 * 60_000 });
    const jobs = data.filter((j) => j.id && j.position);
    yield {
      fetched: jobs.length,
      jobs: jobs.map((j) => ({
        externalId: String(j.id), url: j.url, title: repairEncoding(j.position), company: repairEncoding(j.company),
        location: repairEncoding(j.location) || null, workMode: "remote", eligibility: j.location ? [repairEncoding(j.location)] : null,
        salaryMin: j.salary_min, salaryMax: j.salary_max, salaryCurrency: "USD", salaryPeriod: "annual",
        descriptionHtml: repairEncoding(j.description), skills: j.tags, postedAt: j.date,
      })),
    };
    const oldest = jobs.map((j) => parseDate(j.date)).reduce<Date | null>((a, b) => (!b ? a : a && a < b ? a : b), null);
    return { limitation: feedDepthNote("Remote OK", oldest, from) };
  },
};
