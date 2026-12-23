import { checkUrl, type Fetcher } from "../../core/src/safefetch.ts";
import { MinerError, upstreamError, upstreamTimeout } from "../../core/src/errors.ts";
import { eachIpLine } from "./ipv4.ts";
import type { KvStore } from "./kv.ts";
import { IpTable } from "./table.ts";

export type FeedId = "ipsum" | "tor" | "kev";

export interface FeedSource {
  id: FeedId;
  name: string;
  url: string;
  page: string;
  licence: string;
  /** Fewer entries than this means the download is damaged or a different page: the old list is kept. */
  minEntries: number;
  /**
   * IPsum publishes one bare-address file per level (levels/N.txt = on at least N source blocklists), not counts.
   * `floor` is what a line of the main file means; `extra` lists further files and what their lines mean.
   */
  floor?: number;
  extra?: { url: string; floor: number }[];
  maxBytes: number;
}

export const FEEDS: Record<FeedId, FeedSource> = {
  ipsum: {
    id: "ipsum",
    name: "IPsum (addresses on at least 2 of its 30+ source blocklists)",
    url: "https://raw.githubusercontent.com/stamparm/ipsum/master/levels/2.txt",
    floor: 2,
    extra: [{ url: "https://raw.githubusercontent.com/stamparm/ipsum/master/levels/3.txt", floor: 3 }],
    page: "https://github.com/stamparm/ipsum",
    licence: "The Unlicense (public domain) for IPsum's own work; the 30+ blocklists it aggregates keep their own terms",
    minEntries: 5000,
    maxBytes: 3_000_000,
  },
  tor: {
    id: "tor",
    name: "Tor Project bulk exit list",
    url: "https://check.torproject.org/torbulkexitlist",
    page: "https://metrics.torproject.org/collector.html",
    licence: "Tor Project data, CC0 per metrics.torproject.org; the list endpoint itself states no licence",
    minEntries: 300,
    maxBytes: 400_000,
  },
  kev: {
    id: "kev",
    name: "CISA Known Exploited Vulnerabilities catalog",
    url: "https://www.cisa.gov/sites/default/files/csv/known_exploited_vulnerabilities.csv",
    page: "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
    licence: "CC0-1.0",
    minEntries: 500,
    maxBytes: 4_000_000,
  },
};

export const KEYS = { ipsum: "ipsum:v2", tor: "tor:v2", kev: "kev:v1", meta: "meta:v1" } as const;

export interface FeedMeta {
  fetched_at: string;
  entries: number;
  bytes: number;
  sha256: string;
}
export type Meta = Partial<Record<FeedId, FeedMeta>>;

/** SHA-256 of the downloaded bytes, so a stored list can be tied to the exact file it came from. */
const digest = async (bytes: Uint8Array): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");

const HOSTS = ["raw.githubusercontent.com", "check.torproject.org", "www.cisa.gov"];

async function download(source: FeedSource, fetcher?: Fetcher, from: string = source.url): Promise<Uint8Array> {
  const url = checkUrl(from, HOSTS);
  let res: Response;
  try {
    res = await (fetcher ?? ((u, init) => fetch(u, init)))(url.toString(), { redirect: "manual", signal: AbortSignal.timeout(20_000), headers: { "user-agent": "osuwon-feeds/1.0" } });
  } catch (error) {
    const name = (error as Error)?.name;
    throw name === "TimeoutError" || name === "AbortError" ? upstreamTimeout(`${url.hostname} did not answer in time`) : upstreamError(`${url.hostname} could not be reached`);
  }
  if (res.status !== 200) throw upstreamError(`${url.hostname} answered ${res.status}`);
  const out = new Uint8Array(await res.arrayBuffer());
  if (out.length > source.maxBytes) throw upstreamError(`${url.hostname} sent more than ${source.maxBytes} bytes`);
  return out;
}

/** One KEV row per line: id, date added, vendor, product, tab-separated. */
const KEV_ROW = /^(CVE-\d{4}-\d{4,}),("(?:[^"]|"")*"|[^,\r\n]*),("(?:[^"]|"")*"|[^,\r\n]*),(?:"(?:[^"]|"")*"|[^,\r\n]*),(\d{4}-\d{2}-\d{2}),/gm;
const plain = (field: string) => field.replace(/^"|"$/g, "").replace(/""/g, '"').replace(/[\t\r\n]+/g, " ").trim().slice(0, 80);

export function buildKev(bytes: Uint8Array): { text: string; entries: number } {
  const csv = new TextDecoder().decode(bytes);
  const lines: string[] = [];
  for (const m of csv.matchAll(KEV_ROW)) lines.push(`${m[1]}\t${m[4]}\t${plain(m[2])}\t${plain(m[3])}`);
  return { text: lines.join("\n"), entries: lines.length };
}

/**
 * One table from one or more files. A line's count is the larger of the count written on it (if any) and the floor
 * of the file it is in, so an address in levels/3.txt is stored as 3 and one only in levels/2.txt as 2.
 */
export function buildIpTable(files: { bytes: Uint8Array; floor: number }[]): IpTable {
  const counts = new Map<number, number>();
  for (const f of files) {
    eachIpLine(f.bytes, (ip, count) => {
      const c = Math.max(count, f.floor);
      if (c > (counts.get(ip) ?? 0)) counts.set(ip, c);
    });
  }
  return IpTable.fromEntries(counts);
}

export interface RefreshResult {
  feed: FeedId;
  ok: boolean;
  entries?: number;
  bytes?: number;
  error?: string;
}

/** Downloads one feed, checks it, and replaces the stored copy only if it looks right. A failure leaves the old copy. */
export async function refreshFeed(kv: KvStore, id: FeedId, fetcher?: Fetcher, now = new Date()): Promise<RefreshResult> {
  const source = FEEDS[id];
  try {
    const bytes = await download(source, fetcher);
    const extra = await Promise.all((source.extra ?? []).map(async (e) => ({ bytes: await download(source, fetcher, e.url), floor: e.floor })));
    let entries: number;
    if (id === "kev") {
      const kev = buildKev(bytes);
      if (kev.entries < source.minEntries) throw upstreamError(`only ${kev.entries} rows were readable; expected at least ${source.minEntries}`);
      entries = kev.entries;
      await kv.put(KEYS.kev, kev.text);
    } else {
      const table = buildIpTable([{ bytes, floor: source.floor ?? 1 }, ...extra]);
      if (table.size < source.minEntries) throw upstreamError(`only ${table.size} addresses were readable; expected at least ${source.minEntries}`);
      entries = table.size;
      await kv.put(id === "ipsum" ? KEYS.ipsum : KEYS.tor, table.bytes.buffer as ArrayBuffer);
    }
    const meta = await readMeta(kv);
    const whole = new Uint8Array(bytes.length + extra.reduce((n, e) => n + e.bytes.length, 0));
    whole.set(bytes);
    let at = bytes.length;
    for (const e of extra) { whole.set(e.bytes, at); at += e.bytes.length; }
    meta[id] = { fetched_at: now.toISOString(), entries, bytes: whole.length, sha256: await digest(whole) };
    await kv.put(KEYS.meta, JSON.stringify(meta));
    return { feed: id, ok: true, entries, bytes: whole.length };
  } catch (error) {
    return { feed: id, ok: false, error: error instanceof MinerError ? error.message : (error as Error)?.message ?? "failed" };
  }
}

export async function readMeta(kv: KvStore | undefined): Promise<Meta> {
  try {
    const text = await kv?.get(KEYS.meta, "text");
    const parsed = text ? JSON.parse(text) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/** What each isolate keeps in memory, so most requests read nothing from KV. */
const MEMORY_MS = 10 * 60_000;
const memory = new WeakMap<object, Map<string, { at: number; value: unknown }>>();

async function remembered<T>(kv: KvStore, key: string, load: () => Promise<T | null>): Promise<T | null> {
  let box = memory.get(kv);
  if (!box) memory.set(kv, (box = new Map()));
  const hit = box.get(key);
  if (hit && Date.now() - hit.at < MEMORY_MS) return hit.value as T | null;
  let value: T | null = null;
  try {
    value = await load();
  } catch {
    value = null;
  }
  if (value) box.set(key, { at: Date.now(), value });
  else if (hit) {
    // KV did not answer: the copy already held goes on being used, and KV is asked again in a minute.
    box.set(key, { at: Date.now() - MEMORY_MS + 60_000, value: hit.value });
    return hit.value as T;
  }
  return value;
}

/** The record of the lists, held like the lists themselves, so that answering reads nothing from KV most of the time. */
export const loadMeta = async (kv: KvStore | undefined): Promise<Meta> =>
  (kv ? await remembered(kv, "meta", async () => { const meta = await readMeta(kv); return Object.keys(meta).length ? meta : null; }) : null) ?? {};

export const loadIpTable = (kv: KvStore | undefined, id: "ipsum" | "tor"): Promise<IpTable | null> =>
  kv ? remembered(kv, id, async () => { const b = await kv.get(KEYS[id], "arrayBuffer"); return b ? IpTable.from(b) : null; }) : Promise.resolve(null);

export interface KevEntry {
  added: string;
  vendor: string;
  product: string;
}

export const loadKev = (kv: KvStore | undefined): Promise<Map<string, KevEntry> | null> =>
  kv
    ? remembered(kv, "kev", async () => {
        const text = await kv.get(KEYS.kev, "text");
        if (!text) return null;
        const map = new Map<string, KevEntry>();
        for (const line of text.split("\n")) {
          const [id, added, vendor, product] = line.split("\t");
          if (id) map.set(id, { added, vendor, product });
        }
        return map;
      })
    : Promise.resolve(null);

/** Hours since a feed was fetched, or null if never. */
export const ageHours = (meta: FeedMeta | undefined, now = Date.now()): number | null =>
  meta ? Math.max(0, Math.round(((now - Date.parse(meta.fetched_at)) / 3_600_000) * 10) / 10) : null;

