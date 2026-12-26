import { upstreamError, unavailable } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { askedYear, checkIndicator, findCountry, pick, type Row } from "./logic.ts";
import { SNAPSHOT, SNAPSHOT_DATE } from "./snapshot.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const AGENT = "osuwon-unemployment/1.0 github.com/ace-coderr/osuwon";
const SERIES = "SL.UEM.TOTL.ZS";
const LIMITS = [
  "One indicator: unemployment, total, as a percentage of the total labour force (SL.UEM.TOTL.ZS).",
  "These are modelled ILO estimates, which can differ from a country's own published rate. The series starts in 1991.",
  "A year without a figure is answered with the nearest earlier year, and the answer says which year was used.",
];
const kept = new Map<string, { at: number; rows: Row[]; updated: string | null }>();

interface Series {
  rows: Row[];
  updated: string | null;
  url: string;
  /** Set when the Bank did not answer and the dated copy was used. */
  copied?: boolean;
}

/** The Bank's own answer, or the copy kept with the miner when the Bank does not give one. */
async function series(iso3: string, env: Env): Promise<Series> {
  try {
    return await live(iso3, env);
  } catch (error) {
    const copy = SNAPSHOT[iso3];
    if (!copy) throw error;
    const rows = copy.split(" ").map((r) => r.split(":")).map(([year, value]) => ({ year: Number(year), value: Number(value) }));
    return { rows, updated: SNAPSHOT_DATE, url: `https://data.worldbank.org/indicator/${SERIES}?locations=${iso3}`, copied: true };
  }
}

async function live(iso3: string, env: Env): Promise<Series> {
  const url = `https://api.worldbank.org/v2/country/${iso3}/indicator/${SERIES}?format=json&date=1960:2100&per_page=200`;
  const hit = kept.get(iso3);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return { ...hit, url };
  const res = await safeFetch(url, { allow: ["api.worldbank.org"], timeoutMs: 6_000, maxBytes: 80_000, cacheTtl: 43_200, headers: { "user-agent": AGENT, accept: "application/json" }, fetcher: env.FETCHER });
  if (res.status === 429 || res.status === 403) throw unavailable("api.worldbank.org is refusing requests just now; try again later");
  if (res.status !== 200) throw upstreamError(`api.worldbank.org answered ${res.status}`);
  let body: any;
  try {
    body = JSON.parse(res.text);
  } catch {
    throw upstreamError("the World Bank sent an answer that is not JSON");
  }
  if (!Array.isArray(body) || !body[0] || body[0].message) throw upstreamError("the World Bank sent an answer in an unknown shape");
  const rows: Row[] = (body[1] ?? []).filter((r: any) => typeof r?.value === "number").map((r: any) => ({ year: Number(r.date), value: r.value }));
  const updated = body[0].lastupdated ?? null;
  if (kept.size > 300) kept.clear();
  kept.set(iso3, { at: Date.now(), rows, updated });
  return { rows, updated, url };
}

const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const owner = (name: string) => `${capital(name)}'${name.endsWith("s") ? "" : "s"}`;

export const miner = createMiner<Env>({
  miner: "osuwon-unemployment",
  version: "1.0.0",
  intent: "MACRO_ECONOMIC_INDICATOR_GENERAL",
  path: "/unemployment",
  maxBodyBytes: 2_000,
  perMinute: 30,
  deadlineMs: 12_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["api.worldbank.org"] }),
  async answer(params, env) {
    checkIndicator(params.indicator);
    const text = requireText(params, "country", 256);
    const year = askedYear(params.year, text);
    const country = findCountry(text);
    const inputs = { indicator: "unemployment rate", country: text, ...(year !== null && { year: String(year) }) };
    const method = "Matches the country, then reads the World Bank's yearly series and takes the year asked for, or the latest. No language model.";
    const empty = { rate_pct: null, year_used: null, year_asked: year };
    if (!country) {
      return { inputs, method, sources: [], limits: LIMITS, result: { answer: `No unemployment rate is given: no World Bank country or region is called "${text}".`, ...empty, country: null, iso3: null, latest_year: null } };
    }
    const data = await series(country.iso3, env);
    const row = pick(data.rows, year);
    const latest = data.rows.length ? Math.max(...data.rows.map((r) => r.year)) : null;
    const sources = [{ name: "The World Bank: World Development Indicators: ILO Modelled Estimates database (ILOEST), International Labour Organization", url: data.url, date: data.updated ?? undefined, licence: "CC BY 4.0" }];
    const about = { country: country.name.replace(/^the /, ""), iso3: country.iso3, latest_year: latest };
    if (!row) {
      const why = latest === null ? `the World Bank has no unemployment figure for ${country.name}` : `the World Bank's series for ${country.name} starts after ${year}, in ${Math.min(...data.rows.map((r) => r.year))}`;
      return { inputs, method, sources, limits: LIMITS, result: { answer: `No unemployment rate is given: ${why}.`, ...empty, ...about } };
    }
    const note = year === null ? ", the latest year available" : row.year === year ? "" : `; there is no figure for ${year}, so ${row.year} is used`;
    return {
      inputs, method, sources, limits: LIMITS,
      result: {
        answer: `${owner(country.name)} unemployment rate was ${row.value}% of the labour force in ${row.year}${note} (World Bank, modelled ILO estimate${data.copied ? `, from our copy of ${data.updated}, as the Bank's API did not answer just now` : ""}).`,
        rate_pct: row.value,
        year_used: row.year,
        year_asked: year,
        ...about,
      },
    };
  },
});

export default { fetch: miner.fetch };
