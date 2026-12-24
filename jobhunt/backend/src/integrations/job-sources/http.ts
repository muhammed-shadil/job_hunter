import axios, { AxiosError } from "axios";

const client = axios.create({
  timeout: 45_000,
  headers: { "User-Agent": "JobHunt/1.0 (personal local job search)", Accept: "application/json, application/rss+xml, */*" },
  maxContentLength: 60 * 1024 * 1024,
});

export const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("Search cancelled"));
    const done = () => { clearTimeout(timer); reject(new Error("Search cancelled")); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", done); resolve(); }, ms);
    signal?.addEventListener("abort", done, { once: true });
  });

/** Removes query-string values so API keys never reach logs, the database or the UI. */
const describe = (error: unknown, url: string) => {
  const host = new URL(url).host;
  if (error instanceof AxiosError) {
    if (error.response) return `${host} answered HTTP ${error.response.status}`;
    return `Could not reach ${host} (${error.code ?? "network error"})`;
  }
  return error instanceof Error ? error.message : String(error);
};

export class SourceHttpError extends Error {
  constructor(message: string, public status?: number) { super(message); }
}

interface Options {
  params?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** Reuse a response this fresh. For whole feeds shared by several searches in one morning. */
  cacheMs?: number;
}

const cache = new Map<string, { at: number; data: unknown }>();
const CACHE_ENTRIES = 80;

export async function getData<T>(url: string, options: Options = {}): Promise<T> {
  const key = url + JSON.stringify(options.params ?? {});
  const hit = cache.get(key);
  if (options.cacheMs && hit && Date.now() - hit.at < options.cacheMs) return hit.data as T;

  for (let attempt = 1; ; attempt++) {
    try {
      const { data } = await client.get<T>(url, { params: options.params, signal: options.signal, headers: options.headers });
      if (options.cacheMs) {
        cache.set(key, { at: Date.now(), data });
        setTimeout(() => cache.get(key)?.data === data && cache.delete(key), options.cacheMs).unref();
        if (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value!);
      }
      return data;
    } catch (error) {
      const status = error instanceof AxiosError ? error.response?.status : undefined;
      const retryable = error instanceof AxiosError && error.code !== "ERR_CANCELED" && (status === undefined || status === 429 || status >= 500);
      if (!retryable || attempt >= 4) throw new SourceHttpError(describe(error, url), status);
      const retryAfter = Number((error as AxiosError).response?.headers["retry-after"]);
      await sleep(Math.min(retryAfter > 0 ? retryAfter * 1000 : 1500 * 2 ** (attempt - 1), 60_000), options.signal);
    }
  }
}
