import { unavailable } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import type { KvStore } from "../../../packages/feeds/src/kv.ts";
import { AGREE_PERCENT, ageDays, checkCurrency, ECB_URL, parseEcb, parseRiksbank, RIKSBANK_URL, round, type Ecb, type Riksbank } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
  /** The latest fixing of each bank, kept so that a request never depends on the banks being reachable. */
  RATES?: KvStore;
}

interface Stored {
  riksbank: (Riksbank & { fetched_at: string }) | null;
  ecb: (Ecb & { fetched_at: string }) | null;
  tried_at: string;
}

const KEY = "latest";
/** A copy older than this is refreshed while a caller waits (the schedule should normally have done it already). */
const STALE_MS = 3 * 3_600_000;
/** After an attempt, however it went, the banks are left alone this long: the Riksbank allows 5 calls a minute without a key. */
const RETRY_MS = 10 * 60_000;
/** Past this the newest rate is too old to answer with: the longest run of bank holidays is shorter. */
const MAX_AGE_DAYS = 10;

/** This instance's own copy, with when the banks were last asked. KV holds only the rates themselves, and is written only when
 * one changes, as the free plan allows 1,000 writes a day for the whole account. */
const memory = new WeakMap<KvStore, Stored>();

async function onDisk(env: Env): Promise<Stored | null> {
  try {
    return JSON.parse((await env.RATES?.get(KEY, "text")) ?? "null");
  } catch {
    return null;
  }
}

/** The newer of this instance's copy and the one in KV. */
async function load(env: Env): Promise<Stored | null> {
  const held = env.RATES && memory.get(env.RATES), disk = await onDisk(env);
  return held && (!disk || held.tried_at >= disk.tried_at) ? held : disk;
}

/** What a copy says, leaving out when it was read. */
const said = (s: Stored | null) => JSON.stringify([s?.riksbank && { ...s.riksbank, fetched_at: "" }, s?.ecb && { ...s.ecb, fetched_at: "" }]);

/** Fetches both fixings. A bank that fails keeps its earlier value. */
export async function refresh(env: Env, previous?: Stored | null, now = new Date()): Promise<Stored> {
  const before = previous === undefined ? await load(env) : previous;
  const get = async <T>(url: string, parse: (text: string) => T | null): Promise<(T & { fetched_at: string }) | null> => {
    try {
      const res = await safeFetch(url, { allow: ["api.riksbank.se", "www.ecb.europa.eu"], timeoutMs: 6_000, maxBytes: 20_000, fetcher: env.FETCHER });
      const parsed = res.status === 200 ? parse(res.text) : null;
      if (!parsed) console.error("rate feed unusable", new URL(url).hostname, res.status);
      return parsed && { ...parsed, fetched_at: now.toISOString() };
    } catch (error) {
      console.error("rate feed unreachable", new URL(url).hostname, (error as Error).message);
      return null;
    }
  };
  const [riksbank, ecb] = await Promise.all([get(RIKSBANK_URL, parseRiksbank), get(ECB_URL, parseEcb)]);
  const stored: Stored = { riksbank: riksbank ?? before?.riksbank ?? null, ecb: ecb ?? before?.ecb ?? null, tried_at: now.toISOString() };
  if (env.RATES) {
    memory.set(env.RATES, stored);
    const disk = await onDisk(env);
    if (!disk || said(disk) !== said(stored)) await env.RATES.put(KEY, JSON.stringify(stored));
  }
  return stored;
}

async function current(env: Env, now: Date): Promise<Stored> {
  const stored = await load(env);
  const fresh = (x: { fetched_at: string } | null | undefined) => x && now.getTime() - Date.parse(x.fetched_at) < STALE_MS;
  if (stored && (fresh(stored.riksbank) && fresh(stored.ecb) || now.getTime() - Date.parse(stored.tried_at) < RETRY_MS)) return stored;
  return refresh(env, stored, now);
}

export const miner = createMiner<Env>({
  miner: "osuwon-krona",
  version: "1.0.0",
  intent: "FX_NOW_SEK",
  path: "/krona",
  maxBodyBytes: 4_000,
  perMinute: 120,
  deadlineMs: 12_000,
  browser: true,
  async health(env) {
    const stored = await load(env);
    return { rates: { riksbank: stored?.riksbank?.date ?? null, ecb: stored?.ecb?.date ?? null, tried_at: stored?.tried_at ?? null } };
  },
  async answer(params, env) {
    const asked = requireText(params, "currency", 40);
    checkCurrency(asked);
    const now = new Date();
    const stored = await current(env, now);
    const usable = <T extends { date: string }>(x: T | null) => (x && ageDays(x.date, now) <= MAX_AGE_DAYS ? x : null);
    const riksbank = usable(stored.riksbank), ecb = usable(stored.ecb);
    if (!riksbank && !ecb) throw unavailable("no recent rate from the Riksbank or the ECB; try again shortly");

    const cross = ecb ? round(ecb.sek_per_eur / ecb.usd_per_eur, 5) : null;
    const rate = riksbank?.rate ?? cross!;
    const difference = riksbank && cross ? round((Math.abs(riksbank.rate - cross) / riksbank.rate) * 100, 3) : null;
    const agree = difference === null ? null : difference <= AGREE_PERCENT;
    const date = riksbank?.date ?? ecb!.date;
    const reason = riksbank && ecb
      ? `1 US dollar is ${riksbank.rate} Swedish kronor (Riksbank fixing of ${riksbank.date}). The ECB reference rates of ${ecb.date} give ${cross}, ${difference}% apart${agree ? "" : ", which is more than the 0.5% allowed"}.`
      : riksbank
        ? `1 US dollar is ${riksbank.rate} Swedish kronor (Riksbank fixing of ${riksbank.date}). There is no recent ECB rate to check it against.`
        : `1 US dollar is ${cross} Swedish kronor, computed from the ECB reference rates of ${ecb!.date}. The Riksbank's rate is not available, so this is not cross-checked.`;

    const sources: Source[] = [];
    if (riksbank) sources.push({ name: "Sveriges Riksbank, SWEA API, series SEKUSDPMI", url: RIKSBANK_URL, date: riksbank.date, licence: "free to use and adapt without permission; the Riksbank calls its rates indicative and not for transactions" });
    if (ecb) sources.push({ name: "European Central Bank, euro foreign exchange reference rates", url: ECB_URL, date: ecb.date, licence: "free use with the ECB named as source; free of charge at ecb.europa.eu" });

    return {
      inputs: { currency: asked },
      sources,
      method: "The Riksbank's published USD/SEK fixing, unchanged, beside SEK per euro divided by US dollars per euro from the ECB's reference rates, computed here. No language model.",
      result: {
        rate,
        pair: "USD/SEK",
        inverse_rate: round(1 / rate, 6),
        rate_date: date,
        primary: riksbank ? "riksbank" : "ecb",
        riksbank: riksbank ? { rate: riksbank.rate, date: riksbank.date } : null,
        ecb: ecb ? { rate: cross!, date: ecb.date, usd_per_eur: ecb.usd_per_eur, sek_per_eur: ecb.sek_per_eur } : null,
        difference_percent: difference,
        agree,
        verdict: agree === null ? "unchecked" : agree ? "agree" : "differ",
        reason,
      },
      limits: [
        "Once-a-day reference rates, published on banking days: not a live trading price, and not for transactions. Weekends and holidays return the last one, with its date.",
        "The two banks take their fixings at different times of day, so a small gap is normal.",
        "The inverse rate and the gap between the two banks are calculated here; they are not figures of either bank.",
        "ECB reference rates are free of charge at ecb.europa.eu. The krona per dollar figure from them is a calculation, not a rate the ECB publishes.",
      ],
    };
  },
});

export default {
  fetch: miner.fetch,
  async scheduled(_event: unknown, env: Env, ctx: { waitUntil(work: Promise<unknown>): void }) {
    ctx.waitUntil(refresh(env));
  },
};
