// The same question put to two independent providers, PublicNode and Pocket Network. Neither needs a key.
import { safeFetch, type Fetcher } from "../../core/src/safefetch.ts";
import type { Source } from "../../core/src/receipt.ts";
import type { Chain } from "./chains.ts";

export const PROVIDERS = [
  { name: "PublicNode", url: (c: Chain) => `https://${c.publicnode}.publicnode.com` },
  { name: "Pocket Network", url: (c: Chain) => `https://${c.pocket}.api.pocket.network` },
] as const;

export interface Reading<T> {
  provider: string;
  value: T | null;
  /** Set when the provider did not answer, or answered with an error. */
  error?: string;
}

const AGENT = "osuwon-chain/1.0 github.com/ace-coderr/osuwon";

/**
 * The first try is short: in a log of 89 calls from our Worker on 27 December 2026 each was answered within 150 ms, while
 * PublicNode at other times left a request unanswered. After a second of silence it is better asked again.
 */
export const TRIES_MS = [1_000, 5_000];

async function once(chain: Chain, at: number, method: string, params: unknown[], timeoutMs: number, fetcher?: Fetcher): Promise<unknown> {
  const url = PROVIDERS[at]!.url(chain);
  const res = await safeFetch(url, {
    allow: [new URL(url).hostname],
    timeoutMs,
    // A receipt carries every log the transaction made: several hundred kilobytes for a busy one.
    maxBytes: method === "eth_getTransactionReceipt" ? 2_000_000 : 200_000,
    headers: { "content-type": "application/json", "user-agent": AGENT },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    fetcher,
  });
  let body: any;
  try {
    body = JSON.parse(res.text);
  } catch {
    throw new Error(`answered ${res.status} with no JSON`);
  }
  if (body?.result === undefined) throw new Error(body?.error?.message ? String(body.error.message).slice(0, 120) : `answered ${res.status} with no result`);
  return body.result;
}

/** One provider's answer. A first failure or silence is tried once more, as a public endpoint hands requests to many machines. */
export async function read<T>(chain: Chain, at: number, method: string, params: unknown[], fetcher?: Fetcher): Promise<Reading<T>> {
  const provider = PROVIDERS[at]!.name;
  for (let attempt = 1; ; attempt++) {
    try {
      return { provider, value: (await once(chain, at, method, params, TRIES_MS[attempt - 1]!, fetcher)) as T };
    } catch (error) {
      if (attempt === 2) return { provider, value: null, error: (error as Error).message };
    }
  }
}

/**
 * Both providers' answers. With `graceMs`, once one has answered the other has only that long: one that hangs
 * would otherwise hold the question for its whole time limit, twice over.
 */
export async function both<T>(chain: Chain, method: string, params: unknown[], fetcher?: Fetcher, graceMs?: number): Promise<Reading<T>[]> {
  const runs = [read<T>(chain, 0, method, params, fetcher), read<T>(chain, 1, method, params, fetcher)];
  if (graceMs === undefined) return Promise.all(runs);
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Never settles when neither answers, so that each is then waited for to its own end.
  const late = Promise.any(runs.map(async (run) => { if ((await run).value === null) throw new Error("no answer"); })).then(
    () => new Promise<void>((done) => (timer = setTimeout(done, graceMs))),
    () => new Promise<void>(() => {}),
  );
  const out = await Promise.all(runs.map((run, at) => Promise.race([run, late.then((): Reading<T> => ({ provider: PROVIDERS[at]!.name, value: null, error: "did not answer in time" }))])));
  clearTimeout(timer);
  return out;
}

/** The newest block both providers have, so that both can be asked about the same one. Null when neither answers. */
export async function commonBlock(chain: Chain, fetcher?: Fetcher, graceMs?: number): Promise<number | null> {
  const heads = (await both<string>(chain, "eth_blockNumber", [], fetcher, graceMs)).flatMap((r) => (r.value ? [Number(BigInt(r.value))] : []));
  return heads.length ? Math.min(...heads) : null;
}

export interface Compared<T> {
  value: T | null;
  /** True or false when both answered; null when only one did. */
  agree: boolean | null;
  note: string;
}

/** The first provider's answer, or the second's if the first gave none, and what the pair of them showed. */
export function compare<T>(readings: Reading<T>[], same: (a: T, b: T) => boolean, show: (v: T) => string): Compared<T> {
  const [a, b] = readings as [Reading<T>, Reading<T>];
  if (a.value !== null && b.value !== null) {
    const agree = same(a.value, b.value);
    return { value: a.value, agree, note: agree ? `${a.provider} and ${b.provider} agree.` : `The two providers disagree: ${a.provider} gives ${show(a.value)}, ${b.provider} gives ${show(b.value)}.` };
  }
  const up = a.value !== null ? a : b, down = up === a ? b : a;
  return { value: up.value, agree: null, note: up.value === null ? "Neither provider answered." : `Only ${up.provider} answered (${down.provider} did not), so this is not cross-checked.` };
}

export const sources = (chain: Chain, date: string): Source[] => PROVIDERS.map((p) => ({ name: `${p.name} public RPC, ${chain.name}`, url: p.url(chain), date, licence: "public endpoint, used within its terms" }));

const held = new Map<string, { until: number; value: unknown }>();
/** Kept in this instance's memory only: no storage is written. A failure is not kept. */
export async function memo<T>(key: string, ms: number, work: () => Promise<T>, keep: (v: T) => boolean = () => true): Promise<T> {
  const hit = held.get(key);
  if (hit && Date.now() < hit.until) return hit.value as T;
  const value = await work();
  if (keep(value)) {
    if (held.size > 500) held.clear();
    held.set(key, { until: Date.now() + ms, value });
  }
  return value;
}
