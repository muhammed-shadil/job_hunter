import { getData } from "../http.js";
import type { JobSourceProvider } from "../interfaces/JobSourceProvider.js";
import { BOARD_LIMITATION, boardOptions, searchBoards } from "./boards.js";

interface AshbyJob {
  id: string; title: string; jobUrl: string; employmentType?: string; location?: string; secondaryLocations?: { location: string }[]; publishedAt?: string;
  isListed?: boolean; isRemote?: boolean; workplaceType?: string; descriptionHtml?: string; compensation?: { compensationTierSummary?: string };
}
const displayName = (board: string) => board.charAt(0).toUpperCase() + board.slice(1);

export const AshbyProvider: JobSourceProvider = {
  id: "ashby",
  name: "Ashby career pages",
  integrationType: "COMPANY_BOARDS",
  homepage: "https://www.ashbyhq.com",
  description: "Official public Job Postings API behind many startup career pages. No key needed.",
  coverage: "Worldwide, for the companies you list",
  limitation: BOARD_LIMITATION,
  defaultSettings: { boards: ["airwallex", "cohere", "elevenlabs", "lemonade", "linear", "n8n", "notion", "openai", "posthog", "quora", "ramp", "replit", "revenuecat", "sentry", "supabase", "synthesia", "trm-labs", "vanta", "zapier"] },
  unavailableReason: () => null,
  search(request) {
    return searchBoards(request, async (board) => {
      const data = await getData<{ jobs: AshbyJob[] }>(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}`, { ...boardOptions(request), params: { includeCompensation: "true" } });
      const all = data.jobs.filter((j) => j.isListed !== false);
      return {
        fetched: all.length,
        jobs: all.map((j) => ({
          externalId: j.id, url: j.jobUrl, title: j.title, company: displayName(board),
          location: [j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)].filter(Boolean).join(" / "),
          workMode: j.workplaceType ?? (j.isRemote ? "remote" : null), employmentType: j.employmentType,
          salaryText: j.compensation?.compensationTierSummary, descriptionHtml: j.descriptionHtml, postedAt: j.publishedAt,
        })),
      };
    });
  },
};
