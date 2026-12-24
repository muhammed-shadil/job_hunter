import { getData } from "../http.js";
import type { JobSourceProvider } from "../interfaces/JobSourceProvider.js";
import { BOARD_LIMITATION, boardOptions, searchBoards } from "./boards.js";
import { mapLimit } from "./shared.js";

interface GreenhouseJob { id: number; title: string; absolute_url: string; company_name?: string; location?: { name?: string }; updated_at?: string; first_published?: string; content?: string }

export const GreenhouseProvider: JobSourceProvider = {
  id: "greenhouse",
  name: "Greenhouse career pages",
  integrationType: "COMPANY_BOARDS",
  homepage: "https://www.greenhouse.com",
  description: "Official public Job Board API behind many company career pages. No key needed.",
  coverage: "Worldwide, for the companies you list",
  limitation: BOARD_LIMITATION,
  defaultSettings: {
    boards: ["adyen", "affirm", "airbnb", "anthropic", "asana", "canonical", "careem", "cloudflare", "coinbase", "databricks", "datadog", "deliveroo", "discord", "elastic", "figma", "gitlab", "gocardless", "grafanalabs", "groww", "hellofresh", "inmobi", "lyft", "mongodb", "monzo", "mozilla", "n26", "okta", "reddit", "robinhood", "rubrik", "slice", "stripe", "sumup", "twilio", "zscaler"],
  },
  unavailableReason: () => null,
  search(request) {
    return searchBoards(request, async (board) => {
      const base = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs`;
      const all = (await getData<{ jobs: GreenhouseJob[] }>(request.matchDescription ? `${base}?content=true` : base, boardOptions(request))).jobs;
      const wanted = request.matchDescription ? all : all.filter((j) => request.titleMatches(j.title));
      const detailed = await mapLimit(wanted, 4, (j) => (j.content ? Promise.resolve(j) : getData<GreenhouseJob>(`${base}/${j.id}`, { signal: request.signal })));
      return {
        fetched: all.length,
        jobs: detailed.map((j) => ({
          externalId: `${board}:${j.id}`, url: j.absolute_url, title: j.title, company: j.company_name || board, location: j.location?.name,
          descriptionHtml: j.content, postedAt: j.first_published, sourceUpdatedAt: j.updated_at,
        })),
      };
    });
  },
};
