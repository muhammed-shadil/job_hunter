import { errorMessage } from "../../../utils/errors.js";
import { SourceHttpError } from "../http.js";
import type { RawJob, SearchOutcome, SearchPage, SearchRequest } from "../interfaces/JobSourceProvider.js";
import { mapLimit } from "./shared.js";

export const BOARD_LIMITATION = "Covers only the companies in your board list. Boards show currently open jobs; closed ones are gone.";

export const boardList = (settings: Record<string, unknown>): string[] =>
  Array.isArray(settings.boards) ? settings.boards.filter((b): b is string => typeof b === "string" && /^[\w.-]+$/.test(b)) : [];

/** Shared loop for career-page hosts: one request per company, a few companies at a time. */
export async function* searchBoards(
  request: SearchRequest,
  fetchBoard: (board: string) => Promise<{ jobs: RawJob[]; fetched: number }>,
): AsyncGenerator<SearchPage, SearchOutcome> {
  const boards = boardList(request.settings);
  if (!boards.length) return { limitation: "No company boards are configured. Add some in Job Sources." };
  const errors: string[] = [];
  const missing: string[] = [];
  for (let i = 0; i < boards.length; i += 5) {
    const pages = await mapLimit(boards.slice(i, i + 5), 5, async (board) => {
      try {
        return await fetchBoard(board);
      } catch (error) {
        if (error instanceof SourceHttpError && error.status === 404) missing.push(board);
        else errors.push(`${board}: ${errorMessage(error)}`);
        return null;
      }
    });
    if (request.signal.aborted) throw new Error("Search cancelled");
    for (const page of pages) if (page) yield page;
  }
  return { errors, limitation: missing.length ? `No public board found for: ${missing.join(", ")}. Check the names in Job Sources.` : `Searched ${boards.length} company boards.` };
}

const CACHE = 20 * 60_000;
export const boardOptions = (request: SearchRequest) => ({ signal: request.signal, cacheMs: CACHE });
