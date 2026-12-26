// Compares live answers with a source the miner does not read: forecast and storm with the US National Weather Service's own
// hourly forecast (US cities only), unemployment with Eurostat's labour force survey figures (EU countries only). Eurostat allows
// reuse with the source acknowledged; NWS data is public domain. Neither is used by any miner.
//   node tools/unseen-d/compare.mjs [out.json]
import { writeFileSync } from "node:fs";

const AGENT = "osuwon-check/1.0 github.com/ace-coderr/osuwon";
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(30_000) });
      if (res.status >= 500 && attempt < 5) throw new Error("retry");
      if (!res.ok) throw new Error(`${res.status} from ${new URL(url).hostname}`);
      return await res.json();
    } catch (error) {
      if (attempt >= 5) throw error;
      await sleep(3_000);
    }
  }
}

const miner = (name, query) => get(`https://osuwon-${name}.ace-won.workers.dev/${query}`);
const instant = (text) => Date.parse(`${text.replace(" ", "T")}:00Z`);
const round = (x) => Math.round(x * 10) / 10;

async function weather(city) {
  const q = `?location=${encodeURIComponent(city)}`;
  const forecast = await miner("forecast", `forecast${q}`);
  const storm = await miner("storm", `storm${q}`);
  const [, from, date, to] = /(\d{4}-\d\d-\d\d \d\d:\d\d) to (\d{4}-\d\d-\d\d) (\d\d:\d\d) UTC/.exec(forecast.when);
  const { latitude, longitude } = forecast.place;
  const point = await get(`https://api.weather.gov/points/${latitude.toFixed(4)},${longitude.toFixed(4)}`);
  const hours = (await get(point.properties.forecastHourly)).properties.periods
    .filter((p) => Date.parse(p.startTime) >= instant(from) && Date.parse(p.startTime) < instant(`${date} ${to}`));
  const celsius = hours.map((p) => ((p.temperature - 32) * 5) / 9);
  const wind = Math.max(...hours.map((p) => Math.max(...p.windSpeed.match(/\d+/g).map(Number)) * 1.609344));
  return {
    city, window: forecast.when, nws_hours: hours.length,
    high_c: { ours: forecast.temp_max_c, nws: round(Math.max(...celsius)) },
    low_c: { ours: forecast.temp_min_c, nws: round(Math.min(...celsius)) },
    wind_kmh: { ours: Number(/sustained wind up to ([\d.]+) km\/h/.exec(storm.answer)?.[1]), nws: round(wind) },
  };
}

async function unemployment(country, geo, year) {
  const ours = await miner("unemployment", `unemployment?indicator=unemployment%20rate&country=${encodeURIComponent(country)}&year=${year}`);
  const data = await get(`https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/une_rt_a?geo=${geo}&sex=T&age=Y15-74&unit=PC_ACT&time=${year}`);
  return { country, year, ours: ours.rate_pct, eurostat: Object.values(data.value)[0] ?? null };
}

const CITIES = ["New York", "Chicago", "Houston", "Miami", "Denver", "Seattle", "Phoenix", "Boston"];
const COUNTRIES = [["Germany", "DE"], ["France", "FR"], ["Spain", "ES"], ["Italy", "IT"], ["Netherlands", "NL"], ["Poland", "PL"], ["Sweden", "SE"], ["Greece", "EL"]];

const out = { run_at: new Date().toISOString(), weather: [], unemployment: [] };
for (const city of CITIES) out.weather.push(await weather(city));
for (const [country, geo] of COUNTRIES) out.unemployment.push(await unemployment(country, geo, 2024));

const gap = (rows, pick) => {
  const d = rows.map(pick).map(([a, b]) => Math.abs(a - b)).sort((a, b) => a - b);
  return { cases: d.length, median: round((d[(d.length - 1) >> 1] + d[d.length >> 1]) / 2), largest: round(d.at(-1)) };
};
out.differences = {
  high_c: gap(out.weather, (w) => [w.high_c.ours, w.high_c.nws]),
  low_c: gap(out.weather, (w) => [w.low_c.ours, w.low_c.nws]),
  wind_kmh: gap(out.weather, (w) => [w.wind_kmh.ours, w.wind_kmh.nws]),
  unemployment_points: gap(out.unemployment, (u) => [u.ours, u.eurostat]),
};
console.log(JSON.stringify(out, null, 1));
if (process.argv[2]) writeFileSync(process.argv[2], `${JSON.stringify(out, null, 1)}\n`);
