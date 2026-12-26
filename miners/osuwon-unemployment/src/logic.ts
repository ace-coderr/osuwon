// Which country and which year a caller means, and which figure answers them.
import { invalidInput } from "../../../packages/core/src/errors.ts";
import { COUNTRIES } from "./countries.ts";

export interface Country {
  iso3: string;
  name: string;
}

export const plain = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const ALIASES: Record<string, string> = {
  usa: "USA", us: "USA", "u s": "USA", "u s a": "USA", america: "USA", "united states of america": "USA",
  uk: "GBR", "u k": "GBR", britain: "GBR", "great britain": "GBR", england: "GBR",
  "south korea": "KOR", korea: "KOR", "north korea": "PRK", russia: "RUS", iran: "IRN", egypt: "EGY", syria: "SYR", venezuela: "VEN", yemen: "YEM",
  turkey: "TUR", turkiye: "TUR", vietnam: "VNM", "viet nam": "VNM", laos: "LAO", "ivory coast": "CIV", "cote d ivoire": "CIV", "cape verde": "CPV",
  "czech republic": "CZE", czechia: "CZE", slovakia: "SVK", kyrgyzstan: "KGZ", gambia: "GMB", bahamas: "BHS",
  congo: "COG", "republic of the congo": "COG", "congo brazzaville": "COG", "dr congo": "COD", drc: "COD", "democratic republic of the congo": "COD", "congo kinshasa": "COD",
  "hong kong": "HKG", macau: "MAC", macao: "MAC", burma: "MMR", swaziland: "SWZ", "east timor": "TLS", brunei: "BRN", micronesia: "FSM",
  "st lucia": "LCA", "saint lucia": "LCA", "st kitts and nevis": "KNA", "st vincent": "VCT", uae: "ARE", emirates: "ARE", holland: "NLD", palestine: "PSE",
  somalia: "SOM", macedonia: "MKD", bosnia: "BIH", trinidad: "TTO", "slovak republic": "SVK",
  eu: "EUU", "european union": "EUU", "euro area": "EMU", eurozone: "EMU", world: "WLD", global: "WLD", globally: "WLD", worldwide: "WLD", "sub saharan africa": "SSF",
};

const byCode = new Map(COUNTRIES.map(([iso3, , name]) => [iso3, { iso3, name }]));
const byName = new Map<string, string>();
for (const [iso3, , name, official] of COUNTRIES) for (const n of [name, official, name.replace(/^the /i, "")]) byName.set(plain(n), iso3);
for (const [alias, iso3] of Object.entries(ALIASES)) byName.set(alias, iso3);
const byTwo = new Map(COUNTRIES.map(([iso3, iso2]) => [iso2.toLowerCase(), iso3]));
// Longest names first, so that "Papua New Guinea" is not read as "Guinea".
const named = [...byName.keys()].sort((a, b) => b.length - a.length);

/** A country or region by name, everyday name or code, alone or inside a question. */
export function findCountry(text: string): Country | null {
  const said = plain(text).replace(/^the /, "");
  if (!said) return null;
  let iso3 = byName.get(said) ?? (/^[a-z]{3}$/.test(said) && byCode.has(said.toUpperCase()) ? said.toUpperCase() : undefined) ?? (said.length === 2 ? byTwo.get(said) : undefined);
  if (!iso3 && said.includes(" ")) {
    // In a sentence "us" is usually the pronoun; the capitals say when the country is meant.
    const hay = ` ${/\bUS\b/.test(text) ? said.replace(/\bus\b/, "usa") : said.replace(/\bus\b/g, "")} `;
    const hit = named.find((n) => n.length > 1 && hay.includes(` ${n} `));
    iso3 = hit && byName.get(hit);
  }
  return (iso3 && byCode.get(iso3)) || null;
}

export function askedYear(given: string | undefined, text: string): number | null {
  if (given !== undefined && given.trim() !== "") {
    const n = Number(given);
    if (!Number.isInteger(n) || n < 1960 || n > 2100) throw invalidInput("year must be a whole number from 1960 to 2100");
    return n;
  }
  const m = /\b(19[6-9]\d|20\d\d)\b/.exec(text);
  return m ? Number(m[1]) : null;
}

export function checkIndicator(given: string | undefined): void {
  if (given?.trim() && !/unemploy|jobless|out of work|without (?:a )?(?:job|work)/i.test(given)) throw invalidInput('this miner gives only one indicator, "unemployment rate"');
}

export interface Row {
  year: number;
  value: number;
}

/** The figure for the year asked; if that year has none, the nearest earlier one. Null before the series starts. */
export function pick(rows: readonly Row[], year: number | null): Row | null {
  const newest = [...rows].sort((a, b) => b.year - a.year);
  return (year === null ? newest[0] : newest.find((r) => r.year <= year)) ?? null;
}
