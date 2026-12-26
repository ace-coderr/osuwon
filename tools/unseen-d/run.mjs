// Scores one of the five miners of 26 December against its twenty cases: node run.mjs <name> <base url> [out.json] [set]
// The cases and these checks were committed before the code they score was written. Truth is read from the public source itself,
// with its own reading of it, and for United States forecasts from the US National Weather Service.
// The filings check needs either a contact address for SEC in SEC_CONTACT (none is stored here), or SEC_COUNTS, a file of
// counts read from EDGAR's own company search and keyed "cik|from|to".
import { readFileSync, writeFileSync } from "node:fs";

const [name, base, out, set = name] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(new URL(`${set}.json`, import.meta.url), "utf8"));
const PATHS = { storm: "/storm", forecast: "/forecast", screening: "/screen", unemployment: "/unemployment", filings: "/filings" };
const UA = "research-client/1.0 github.com/ace-coderr/osuwon";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url, headers = {}) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, ...headers }, signal: AbortSignal.timeout(40_000) });
      return { status: res.status, body: await res.json().catch(() => null) };
    } catch (error) {
      if (i === 3) throw error;
      await sleep(3000);
    }
  }
}
const eq = (wrong, label, got, want) => { if (got !== want) wrong.push(`${label}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
const near = (wrong, label, got, want, tol) => { if (!(typeof got === "number" && Math.abs(got - want) <= tol)) wrong.push(`${label}: ${JSON.stringify(got)}, the source gives ${Math.round(want * 1000) / 1000}`); };
const num = (x) => typeof x === "number" && Number.isFinite(x);

const met = async (kind, place) => (await getJson(`https://api.met.no/weatherapi/locationforecast/2.0/${kind}?lat=${Number(place.latitude).toFixed(4)}&lon=${Number(place.longitude).toFixed(4)}`)).body.properties.timeseries;
/** Steps of the series that begin inside the window, each with the hours of it that fall inside. */
function inWindow(series, hours, now = Date.now()) {
  const start = Math.floor(now / 3600_000) * 3600_000, end = start + hours * 3600_000;
  return series.map((s, i) => ({ s, from: Date.parse(s.time), to: i + 1 < series.length ? Date.parse(series[i + 1].time) : Date.parse(s.time) + 3600_000 }))
    .filter((x) => x.to > start && x.from < end)
    .map((x) => ({ data: x.s.data, at: x.from, hours: (Math.min(x.to, end) - Math.max(x.from, start)) / 3600_000, step: (x.to - x.from) / 3600_000 }));
}
const rainOf = (x) => {
  const d = x.step <= 1 ? x.data.next_1_hours : x.data.next_6_hours;
  return (d?.details?.precipitation_amount ?? 0) * (x.hours / (x.step <= 1 ? 1 : 6));
};
const curve = (v, points) => { let [a, b] = [0, 0]; for (let i = 0; i < points.length; i++) { const p = points[i], s = 0.25 * (i + 1); if (v <= p) return b + (s - b) * (v - a) / (p - a); [a, b] = [p, s]; } return 1; };
const level = (s) => (s < 0.25 ? "LOW" : s < 0.5 ? "MODERATE" : s < 0.75 ? "HIGH" : "SEVERE");

function weatherCommon(e, b, wrong) {
  if (e.country_code) eq(wrong, "country", b.place?.country_code, e.country_code);
  if (typeof b.location !== "string" || !b.location) wrong.push("no location");
}

const checks = {
  async storm(e, q, b, wrong) {
    const hours = q.window_hours ?? e.hours ?? 24;
    if (!e.found) return void (b.risk_score === null || wrong.push(`a score (${b.risk_score}) without a place`));
    weatherCommon(e, b, wrong);
    if (!(num(b.risk_score) && b.risk_score >= 0 && b.risk_score <= 1)) return void wrong.push(`risk_score ${b.risk_score}`);
    eq(wrong, "risk_level", b.risk_level, level(b.risk_score));
    eq(wrong, "window hours", b.window_hours, hours);
    if (e.nordic) { if (!num(b.peak_gust_kmh)) wrong.push("no gust in the Nordic region"); } else if (b.peak_gust_kmh !== null) wrong.push(`a gust (${b.peak_gust_kmh}) where MET Norway gives none`);
    const steps = inWindow(await met("complete", b.place), hours);
    const wind = Math.max(...steps.map((x) => x.data.instant.details.wind_speed * 3.6));
    const total = steps.reduce((t, x) => t + rainOf(x), 0);
    near(wrong, "precipitation_mm", b.precipitation_mm, total, Math.max(1.5, total * 0.2));
    const gusts = steps.map((x) => x.data.instant.details.wind_speed_of_gust).filter(num);
    const day = Math.max(0, ...steps.map((x, i) => { let t = 0; for (let j = i; j < steps.length && steps[j].at < x.at + 24 * 3600_000; j++) t += rainOf(steps[j]); return t; }));
    let floor = Math.max(curve(wind, [39, 62, 89, 118]), curve(day, [20, 50, 100, 200]), gusts.length ? curve(Math.max(...gusts) * 3.6, [60, 90, 120, 160]) : 0);
    const thunder = steps.map((x) => x.data.next_1_hours?.details?.probability_of_thunder).filter(num);
    if (thunder.length) floor = Math.max(floor, 0.5 * Math.max(...thunder) / 100);
    if (b.place.country_code === "US") {
      if (!Array.isArray(b.official_alerts)) wrong.push("official alerts not reported inside the US");
      if (b.risk_score < floor - 0.08) wrong.push(`score ${b.risk_score} below what the forecast alone gives, ${floor.toFixed(3)}`);
      const alerts = (await getJson(`https://api.weather.gov/alerts/active?point=${b.place.latitude},${b.place.longitude}`)).body?.features ?? [];
      const warnings = alerts.filter((a) => /(storm|tornado|hurricane|wind|flood|blizzard).*warning/i.test(a.properties.event));
      if (warnings.length && b.risk_score < 0.45) wrong.push(`${warnings.length} NWS warnings, score only ${b.risk_score}`);
    } else near(wrong, "risk_score", b.risk_score, floor, 0.08);
  },
  async forecast(e, q, b, wrong) {
    const hours = q.window_hours ?? e.hours ?? 24;
    if (!e.found) return void ((b.temp_max_c === null && b.temp_min_c === null) || wrong.push("temperatures without a place"));
    weatherCommon(e, b, wrong);
    eq(wrong, "window hours", b.window_hours, hours);
    if (!(num(b.temp_max_c) && num(b.temp_min_c) && b.temp_max_c >= b.temp_min_c)) return void wrong.push(`high ${b.temp_max_c}, low ${b.temp_min_c}`);
    if (typeof b.when !== "string" || typeof b.condition !== "string") wrong.push("when or condition missing");
    if (e.nordic) { if (!num(b.precipitation_probability_pct)) wrong.push("no rain probability in the Nordic region"); } else if (b.precipitation_probability_pct !== null) wrong.push(`a rain probability (${b.precipitation_probability_pct}) where MET Norway gives none`);
    const steps = inWindow(await met("compact", b.place), hours);
    const temps = steps.flatMap((x) => [x.data.instant.details.air_temperature, ...(x.step > 1 ? [x.data.next_6_hours?.details?.air_temperature_max, x.data.next_6_hours?.details?.air_temperature_min] : [])]).filter(num);
    near(wrong, "temp_max_c", b.temp_max_c, Math.max(...temps), 0.8);
    near(wrong, "temp_min_c", b.temp_min_c, Math.min(...temps), 0.8);
    if (e.compare === "nws") {
      const point = (await getJson(`https://api.weather.gov/points/${b.place.latitude},${b.place.longitude}`)).body;
      const periods = (await getJson(point.properties.forecastHourly)).body.properties.periods;
      const start = Math.floor(Date.now() / 3600_000) * 3600_000;
      const nws = periods.filter((p) => Date.parse(p.startTime) >= start && Date.parse(p.startTime) < start + hours * 3600_000).map((p) => (p.temperatureUnit === "F" ? (p.temperature - 32) * 5 / 9 : p.temperature));
      near(wrong, "high against NWS", b.temp_max_c, Math.max(...nws), 5);
      near(wrong, "low against NWS", b.temp_min_c, Math.min(...nws), 5);
    }
  },
  async screening(e, q, b, wrong) {
    eq(wrong, "matched", b.matched, e.matched);
    const matches = Array.isArray(b.matches) ? b.matches : [];
    if (!Array.isArray(b.matches) || !Array.isArray(b.lists) || !b.lists.length) wrong.push("matches or lists missing");
    if (!(num(b.match_score) && b.match_score >= 0 && b.match_score <= 1)) wrong.push(`match_score ${b.match_score}`);
    if (e.list && !matches.some((m) => m.list === e.list && m.match === "exact")) wrong.push(`no exact entry from ${e.list}`);
    if (e.matched === false && matches.some((m) => m.match === "exact")) wrong.push("an exact entry for a name that should have none");
    if (e.possible && !matches.some((m) => m.match === "possible")) wrong.push("no possible match shown");
    if (e.none && matches.length) wrong.push(`${matches.length} entries for a name on no list`);
    if (e.matched === false && /\bis sanctioned\b/i.test(b.answer ?? "")) wrong.push("calls the name sanctioned");
    for (const m of matches) if (!m.name || !m.list || !m.entry || !m.list_date) { wrong.push("an entry without name, list, entry or list date"); break; }
  },
  async unemployment(e, q, b, wrong) {
    if (e.found === false || (!e.iso3 && e.year === null)) return void (b.rate_pct === null || wrong.push(`a rate (${b.rate_pct}) with no data`));
    eq(wrong, "country", b.iso3, e.iso3);
    const rows = (await getJson(`https://api.worldbank.org/v2/country/${e.iso3}/indicator/SL.UEM.TOTL.ZS?format=json&date=1960:2026&per_page=100`)).body[1].filter((r) => r.value !== null);
    if (e.year === null) return void (b.rate_pct === null || wrong.push(`a rate (${b.rate_pct}) before the series starts`));
    const want = e.year === "latest" ? rows[0] : rows.find((r) => Number(r.date) === e.year);
    eq(wrong, "year used", b.year_used, Number(want.date));
    near(wrong, "rate_pct", b.rate_pct, want.value, 0.0005);
    if (!(b.answer ?? "").includes(String(Number(want.date)))) wrong.push("the answer does not say which year");
  },
  async filings(e, q, b, wrong) {
    if (e.found === false) return void (b.filing_count === null || wrong.push(`a count (${b.filing_count}) for no registrant`));
    eq(wrong, "cik", b.cik, e.cik);
    if (e.no_data) return void (b.filing_count === null || wrong.push(`a count (${b.filing_count}) for a period EDGAR does not cover`));
    const day = (t) => new Date(t).toISOString().slice(0, 10), now = new Date(), p = e.period;
    let from, to = day(now);
    if (p.days) from = day(now - p.days * 86400_000);
    if (p.months) { const d = new Date(now); d.setUTCMonth(d.getUTCMonth() - p.months); from = day(d); }
    if (p.year) [from, to] = [`${p.year}-01-01`, `${p.year}-12-31`];
    if (p.last_quarter) { const q0 = Math.floor(now.getUTCMonth() / 3) * 3; from = day(Date.UTC(now.getUTCFullYear(), q0 - 3, 1)); to = day(Date.UTC(now.getUTCFullYear(), q0, 0)); }
    if (p.from) from = p.from;
    if (p.to) to = p.to;
    let count;
    if (process.env.SEC_COUNTS) {
      count = JSON.parse(readFileSync(process.env.SEC_COUNTS, "utf8")).counts[`${e.cik}|${from}|${to}`];
      if (typeof count !== "number") return void wrong.push(`not checked: no EDGAR count for ${e.cik} from ${from} to ${to}`);
    } else {
      const contact = process.env.SEC_CONTACT;
      if (!contact) return void wrong.push("not checked: neither SEC_COUNTS nor SEC_CONTACT is set");
      const headers = { "user-agent": `research-client/1.0 ${contact}` };
      await sleep(300);
      const sub = (await getJson(`https://data.sec.gov/submissions/CIK${String(e.cik).padStart(10, "0")}.json`, headers)).body;
      const dates = [...sub.filings.recent.filingDate];
      for (const f of sub.filings.files) if (f.filingTo >= from && f.filingFrom <= to) { await sleep(300); dates.push(...(await getJson(`https://data.sec.gov/submissions/${f.name}`, headers)).body.filingDate); }
      count = dates.filter((d) => d >= from && d <= to).length;
    }
    eq(wrong, "filing_count", b.filing_count, count);
    eq(wrong, "filings listed", b.filings?.length, Math.min(count, 40));
    eq(wrong, "urls listed", b.urls?.length, Math.min(count, 40));
  },
};

const results = [];
for (const c of cases) {
  const wrong = [];
  let status = 0, ms = 0;
  try {
    const t = performance.now();
    const res = await getJson(`${base}${PATHS[name]}?${new URLSearchParams(c.q)}`);
    ms = Math.round(performance.now() - t);
    status = res.status;
    if (status !== 200) wrong.push(`status ${status}: ${res.body?.error?.message}`);
    else {
      if (typeof res.body.answer !== "string" || !res.body.answer) wrong.push("no answer sentence");
      await checks[name](c.expect, c.q, res.body, wrong);
    }
  } catch (error) {
    wrong.push(`check failed: ${error.message}`);
  }
  results.push({ id: c.id, status, ms, pass: !wrong.length, wrong });
  console.log(c.id, wrong.length ? `FAIL ${wrong.join("; ")}` : "pass", `${ms} ms`);
  await sleep(2100);
}
const passed = results.filter((r) => r.pass).length;
console.log(`${passed} of ${results.length}`);
if (out) writeFileSync(out, JSON.stringify({ set, run_at: new Date().toISOString(), passed, of: results.length, results }, null, 1));
