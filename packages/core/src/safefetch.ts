import { linkNotAllowed, MinerError, upstreamError, upstreamTimeout } from "./errors.ts";
import { readCapped } from "./input.ts";

export type Fetcher = (url: string, init?: any) => Promise<Response>;

export interface SafeFetchOptions {
  /** Exact host names that may be fetched. Nothing else is. */
  allow: readonly string[];
  timeoutMs: number;
  maxBytes: number;
  /** Keep the first `maxBytes` of a longer response instead of failing. */
  truncate?: boolean;
  /** Asked after each piece: true stops the reading there, and the text so far is returned. */
  enough?: (piece: string, soFar: () => string) => boolean;
  headers?: Record<string, string>;
  /** Sent as a POST, for a source that is asked that way (JSON-RPC). A POST is not cached at the edge. */
  body?: string;
  /** Cache successful responses at the edge for this many seconds. */
  cacheTtl?: number;
  fetcher?: Fetcher;
}

export interface SafeResponse {
  status: number;
  text: string;
  url: string;
  contentType: string;
  date: string;
  /** The `Expires` header, for a source that says how long to keep its answer. */
  expires: string;
  /** The `Last-Modified` header, to send back as `If-Modified-Since` when asking again. */
  lastModified: string;
  truncated: boolean;
}

export function checkUrl(raw: string, allow: readonly string[]): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw linkNotAllowed("not a valid URL");
  }
  if (url.protocol !== "https:") throw linkNotAllowed("only https links are fetched");
  if (url.username || url.password) throw linkNotAllowed("links with credentials are not fetched");
  if (url.port && url.port !== "443") throw linkNotAllowed("only the default https port is fetched");
  if (!allow.includes(url.hostname.toLowerCase())) {
    throw linkNotAllowed(`host is not on the allow-list: ${allow.join(", ")}. Send the text itself instead.`);
  }
  return url;
}

/** GET from an allow-listed host, with a timeout, a size cap and every redirect re-checked. */
export async function safeFetch(raw: string, options: SafeFetchOptions): Promise<SafeResponse> {
  const fetcher: Fetcher = options.fetcher ?? ((u, init) => fetch(u, init));
  const signal = AbortSignal.timeout(options.timeoutMs);
  let url = checkUrl(raw, options.allow);
  try {
    for (let hop = 0; hop < 4; hop++) {
      const init: Record<string, unknown> = { redirect: "manual", signal, headers: options.headers ?? {} };
      if (options.body !== undefined) Object.assign(init, { method: "POST", body: options.body });
      else if (options.cacheTtl) init.cf = { cacheTtlByStatus: { "200-299": options.cacheTtl, "300-599": 0 }, cacheEverything: true };
      const response = await fetcher(url.toString(), init);
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        url = checkUrl(new URL(location, url).toString(), options.allow);
        continue;
      }
      let truncated = false;
      const text = await readCapped(response.body, options.maxBytes, () =>
        upstreamError(`${url.hostname} response is over ${options.maxBytes} bytes`), options.truncate ? () => { truncated = true; } : undefined, options.enough);
      return {
        truncated,
        status: response.status,
        text,
        url: url.toString(),
        contentType: response.headers.get("content-type") ?? "",
        date: response.headers.get("date") ?? "",
        expires: response.headers.get("expires") ?? "",
        lastModified: response.headers.get("last-modified") ?? "",
      };
    }
    throw upstreamError(`${url.hostname} redirected too many times`);
  } catch (error) {
    if (error instanceof MinerError) throw error;
    const name = (error as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw upstreamTimeout(`${url.hostname} did not answer within ${options.timeoutMs} ms`);
    throw upstreamError(`${url.hostname} could not be reached`);
  }
}
