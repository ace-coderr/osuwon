import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { amountIn, currencyIn, ECB } from "./currencies.ts";
import { ecbCross, nbpCross, nbpTable, type Rate } from "./rates.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const LIMITS = [
  "Central banks' reference and mid rates, published once a day or once a week: not a live market or dealing rate, and no fee or margin is counted.",
  "The European Central Bank quotes about 30 currencies; the rest come from the Polish central bank, many of them weekly.",
  "An official rate can differ widely from what is paid in a country with a parallel market.",
  "No cryptocurrency, metal or share.",
];
const METHOD = "Where the European Central Bank quotes both currencies, the cross of its euro reference rates on its last publishing day, with the Polish central bank's cross beside it as a check. Otherwise the cross of the Polish central bank's mid rates against the złoty, table A (daily) or B (weekly). converted_amount is the amount times that rate: our calculation. No language model.";

const rounded = (n: number) => (n === 0 ? 0 : n >= 1 ? Math.round(n * 1e4) / 1e4 : Number(n.toPrecision(6)));
const written = (n: number) => {
  const s = n >= 1000 ? n.toFixed(2) : String(rounded(n));
  const [whole, part] = s.split(".");
  return whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (part ? `.${part}` : "");
};

export const miner = createMiner<Env>({
  miner: "osuwon-currency",
  version: "1.0.0",
  intent: "CURRENCY_EXCHANGE_CONVERT",
  path: "/currency",
  maxBodyBytes: 2_000,
  perMinute: 40,
  deadlineMs: 20_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["data-api.ecb.europa.eu", "api.nbp.pl"] }),
  async answer(params, env) {
    const fromText = requireText(params, "from_currency", 120), toText = requireText(params, "to_currency", 120);
    const amountText = (params.amount ?? "").trim().slice(0, 40), dateText = (params.date ?? "").trim().slice(0, 40);
    const inputs = { from_currency: fromText, to_currency: toText, ...(amountText ? { amount: amountText } : {}), ...(dateText ? { date: dateText } : {}) };
    const nothing = (why: string) => ({
      inputs, method: METHOD, sources: [], limits: LIMITS,
      result: { answer: `No conversion is given: ${why}.`, converted_amount: null, amount: null, from_currency: null, to_currency: null, rate: null, rate_date: null },
    });
    // An amount may be written with the currency, as in "100 USD".
    const inFrom = /\d[\d.,]*\s*(?:k|m|bn|thousand|million|billion)?\b/i.exec(fromText)?.[0];
    const amount = amountText ? amountIn(amountText) : inFrom ? amountIn(inFrom.trim()) : 1;
    if (amount === null) return nothing(`"${amountText || inFrom}" is not an amount this reads`);
    const today = new Date().toISOString().slice(0, 10);
    const date = dateText || today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) return nothing("write a date as YYYY-MM-DD");
    if (date > today) return nothing(`${date} has not happened: there is no rate for the future`);
    if (date < "2004-01-01") return nothing("dates before 2004 are not read");

    // Which codes exist is asked of the weekly table only when a code is not one the ECB quotes.
    let listed: Set<string> | null = null;
    const texts = [fromText, toText];
    const first = texts.map((t) => currencyIn(t, (c) => ECB.has(c)));
    if (first.some((m) => !m || !("code" in m) || !ECB.has(m.code))) {
      const [a, b] = await Promise.all([nbpTable("A", date, env.FETCHER), nbpTable("B", date, env.FETCHER)]).catch(() => [null, null]);
      if (!a || !b) throw upstreamError("the central bank's table did not answer; ask again");
      listed = new Set([...ECB, ...a.rates.map((r) => r.code), ...b.rates.map((r) => r.code), "PLN"]);
    }
    const known = (c: string) => ECB.has(c) || Boolean(listed?.has(c));
    const [from, to] = texts.map((t) => currencyIn(t, known));
    for (const m of [from, to]) if (!m || "unknown" in m) return nothing(m && "unknown" in m ? m.unknown : "both currencies are needed");
    const f = (from as { code: string; assumed?: string }), t = (to as { code: string; assumed?: string });
    for (const m of [f, t]) if (!known(m.code)) return nothing(`neither central bank publishes a rate for ${m.code}`);

    let used: Rate | null = null, bank: "ecb" | "nbp" = "ecb", check: Rate | null = null;
    try {
      if (f.code === t.code) used = { rate: 1, date };
      else if (ECB.has(f.code) && ECB.has(t.code)) {
        [used, check] = await Promise.all([ecbCross(f.code, t.code, date, env.FETCHER), nbpCross(f.code, t.code, date, env.FETCHER).catch(() => null)]);
      }
    } catch {
      used = null;
    }
    if (!used) {
      bank = "nbp";
      used = await nbpCross(f.code, t.code, date, env.FETCHER).catch(() => null);
      check = null;
    }
    if (!used) throw upstreamError(`no rate could be read for ${f.code} and ${t.code} just now; ask again`);

    const converted = rounded(amount * used.rate);
    const weekly = used.table === "B";
    const source = f.code === t.code
      ? "the same currency"
      : bank === "ecb"
        ? `from the European Central Bank's euro reference rates of ${used.date}`
        : `from the mid rates of Narodowy Bank Polski (nbp.pl), ${weekly ? "weekly table B" : "table A"} of ${used.date}`;
    const assumed = [f.assumed, t.assumed].filter(Boolean).join("; ");
    const differs = check ? Math.round((check.rate / used.rate - 1) * 10_000) / 100 : null;
    const stale = used.date < date && f.code !== t.code ? ` ${used.date} is the last rate published up to ${date}.` : "";
    const retrieved = new Date().toISOString().slice(0, 19) + "Z";
    return {
      inputs, method: METHOD, limits: LIMITS,
      sources: [
        ...(bank === "ecb" ? [{ name: "European Central Bank, euro reference rates", url: "https://data.ecb.europa.eu/", date: used.date, licence: "free use with the source cited" }] : []),
        ...(bank === "nbp" || check ? [{ name: "nbp.pl, exchange rate tables", url: "https://api.nbp.pl/", date: (bank === "nbp" ? used : check!).date, licence: "re-use with the source and date stated" }] : []),
      ],
      result: {
        answer: `${written(amount)} ${f.code} = ${written(converted)} ${t.code}, at 1 ${f.code} = ${written(used.rate)} ${t.code}, our calculation ${source}.${stale}${check ? ` Narodowy Bank Polski's rates of ${check.date} give ${written(amount * check.rate)} ${t.code}, ${Math.abs(differs!).toFixed(2)}% ${differs! < 0 ? "less" : "more"}.` : ""}${assumed ? ` Note: ${assumed}.` : ""} A reference rate, not a dealing rate.`,
        converted_amount: converted,
        amount,
        from_currency: f.code,
        to_currency: t.code,
        rate: Number(used.rate.toPrecision(10)),
        rate_date: used.date,
        rate_source: bank === "ecb" ? "European Central Bank" : `Narodowy Bank Polski (nbp.pl), table ${used.table}`,
        check_converted_amount: check ? rounded(amount * check.rate) : null,
        check_difference_pct: differs,
        data_retrieved_at: retrieved,
      },
    };
  },
});

export default { fetch: miner.fetch };
