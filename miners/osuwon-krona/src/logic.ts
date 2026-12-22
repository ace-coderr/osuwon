import { invalidInput } from "../../../packages/core/src/errors.ts";

export const RIKSBANK_URL = "https://api.riksbank.se/swea/v1/Observations/Latest/SEKUSDPMI";
export const ECB_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
/** The Intent scores a rate to 0.5%, so two fixings further apart than that do not agree. */
export const AGREE_PERCENT = 0.5;

/** Only the Swedish krona against the US dollar. The direction of the answer is always kronor per dollar. */
export function checkCurrency(input: string): void {
  const key = input.toUpperCase().replace(/[\s/_:-]+/g, "");
  if (!["SEK", "USDSEK", "SEKUSD", "SWEDISHKRONA", "SWEDISHKRONOR", "SWEDISHKROWN"].includes(key)) {
    throw invalidInput("only the Swedish krona is served: send SEK, USD/SEK or SEK/USD");
  }
}

export interface Riksbank {
  rate: number;
  date: string;
}
export interface Ecb {
  usd_per_eur: number;
  sek_per_eur: number;
  date: string;
}

const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
/** Kronor per dollar has stayed well inside these bounds; anything else is a broken feed, not a rate. */
const plausible = (n: number) => Number.isFinite(n) && n > 4 && n < 25;

export function parseRiksbank(text: string): Riksbank | null {
  try {
    const { date, value } = JSON.parse(text);
    return isDate(date) && typeof value === "number" && plausible(value) ? { rate: value, date } : null;
  } catch {
    return null;
  }
}

export function parseEcb(xml: string): Ecb | null {
  const date = /time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1];
  const of = (code: string) => Number(new RegExp(`currency=['"]${code}['"]\\s+rate=['"]([0-9.]+)['"]`).exec(xml)?.[1]);
  const usd = of("USD"), sek = of("SEK");
  return date && usd > 0 && plausible(sek / usd) ? { usd_per_eur: usd, sek_per_eur: sek, date } : null;
}

export const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;
export const ageDays = (date: string, now: Date) => Math.floor((now.getTime() - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
