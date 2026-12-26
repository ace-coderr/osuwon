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

async function once(chain: Chain, at: number, method: string, params: unknown[], fetcher?: Fetcher): Promise<unknown> {
  const url = PROVIDERS[at]!.url(chain);
  const res = await safeFetch(url, {
    allow: [new URL(url).hostname],
    timeoutMs: 5_000,
    maxBytes: 200_000,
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

/** One provider's answer. A first failure is tried once more, as a public endpoint hands requests to many machines. */
export async function read<T>(chain: Chain, at: number, method: string, params: unknown[], fetcher?: Fetcher): Promise<Reading<T>> {
  const provider = PROVIDERS[at]!.name;
  for (let attempt = 1; ; attempt++) {
    try {
      return { provider, value: (await once(chain, at, method, params, fetcher)) as T };
    } catch (error) {
      if (attempt === 2) return { provider, value: null, error: (error as Error).message };
    }
  }
}

export const both = <T>(chain: Chain, method: string, params: unknown[], fetcher?: Fetcher) => Promise.all([read<T>(chain, 0, method, params, fetcher), read<T>(chain, 1, method, params, fetcher)]);

/** The newest block both providers have, so that both can be asked about the same one. Null when neither answers. */
export async function commonBlock(chain: Chain, fetcher?: Fetcher): Promise<number | null> {
  const heads = (await both<string>(chain, "eth_blockNumber", [], fetcher)).flatMap((r) => (r.value ? [Number(BigInt(r.value))] : []));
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
