import { getData } from "../http.js";
import type { JobSourceProvider } from "../interfaces/JobSourceProvider.js";
import { BOARD_LIMITATION, boardOptions, searchBoards } from "./boards.js";

interface LeverJob {
  id: string; text: string; hostedUrl: string; createdAt: number; country?: string | null; workplaceType?: string; description?: string;
  additional?: string; lists?: { text: string; content: string }[]; categories?: { commitment?: string; location?: string; team?: string; allLocations?: string[] };
  salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
}
const displayName = (board: string) => board.charAt(0).toUpperCase() + board.slice(1);

export const LeverProvider: JobSourceProvider = {
  id: "lever",
  name: "Lever career pages",
  integrationType: "COMPANY_BOARDS",
  homepage: "https://www.lever.co",
  description: "Official public Postings API behind many company career pages. No key needed.",
  coverage: "Worldwide, for the companies you list",
  limitation: BOARD_LIMITATION,
  defaultSettings: { boards: ["binance", "cred", "fampay", "hevodata", "jumpcloud", "meesho", "mindtickle", "outreach", "palantir", "paytm", "porter", "swile", "veeva", "zeta"] },
  unavailableReason: () => null,
  search(request) {
    return searchBoards(request, async (board) => {
      const all = await getData<LeverJob[]>(`https://api.lever.co/v0/postings/${encodeURIComponent(board)}`, { ...boardOptions(request), params: { mode: "json" } });
      return {
        fetched: all.length,
        jobs: all.map((j) => ({
          externalId: j.id, url: j.hostedUrl, title: j.text, company: displayName(board),
          location: (j.categories?.allLocations?.length ? j.categories.allLocations : [j.categories?.location]).filter(Boolean).join(" / "),
          countryCode: j.country, workMode: j.workplaceType, employmentType: j.categories?.commitment,
          salaryMin: j.salaryRange?.min, salaryMax: j.salaryRange?.max, salaryCurrency: j.salaryRange?.currency, salaryPeriod: j.salaryRange?.interval,
          descriptionHtml: [j.description, ...(j.lists ?? []).map((l) => `<h3>${l.text}</h3><ul>${l.content}</ul>`), j.additional].filter(Boolean).join("\n"),
          postedAt: j.createdAt,
        })),
      };
    });
  },
};
