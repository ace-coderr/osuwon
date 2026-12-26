// Sets each figure the miner took from the airport archive against a second record: NOAA's own hourly reports (GHCNh)
// for the same airport and day. Arguments: coverage file, output file.
import { readFileSync, writeFileSync } from "node:fs";
const [from, out] = process.argv.slice(2);
const rows = JSON.parse(readFileSync(from, "utf8")).filter((r) => r.temp_max_c !== null);
const get = async (url, text = false) => {
  for (let i = 0; i < 6; i++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(60_000) }); const t = await r.text(); return text ? t : t.trim() ? JSON.parse(t.trim().endsWith("]") ? t : `${t}]`) : []; } catch { await new Promise((s) => setTimeout(s, 4000)); }
  }
  return null;
};
const csv = (await get("https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/doc/ghcnh-station-list.csv", true)).split(/\r?\n/);
const head = csv[0].split(",");
const byIcao = new Map(csv.slice(1).map((l) => l.split(",")).filter((f) => f[head.indexOf("ICAO")]).map((f) => [f[head.indexOf("ICAO")].trim(), { id: f[head.indexOf("GHCN_ID")], lon: Number(f[head.indexOf("LONGITUDE")]) }]));
const compared = [];
for (const r of rows.filter((x) => x.source?.includes("Iowa"))) {
  const station = byIcao.get(r.station_id) ?? byIcao.get(`K${r.station_id}`);
  if (!station) { compared.push({ ...r, noaa: null, why: "NOAA's list has no station with this code" }); continue; }
  const start = Date.parse(`${r.date}T00:00:00Z`) - Math.round(station.lon / 15) * 3_600_000;
  const at = (ms) => new Date(ms).toISOString().slice(0, 19);
  const list = await get(`https://www.ncei.noaa.gov/access/services/data/v1?dataset=global-historical-climatology-network-hourly&format=json&dataTypes=temperature,DATE&stations=${station.id}&startDate=${at(start)}&endDate=${at(start + 86_399_000)}`);
  const temps = (list ?? []).map((x) => Number(x.temperature)).filter(Number.isFinite);
  const noaa = temps.length >= 8 ? Math.round(Math.max(...temps) * 10) / 10 : null;
  compared.push({ city: r.city, date: r.date, station_id: r.station_id, miner: r.temp_max_c, noaa, reports: temps.length });
}
const both = compared.filter((c) => c.noaa !== null);
const within = (d) => both.filter((c) => Math.abs(c.miner - c.noaa) <= d).length;
const summary = { figures: rows.length, from_the_airport_archive: compared.length, compared: both.length, within_0_6_c: within(0.6), within_1_5_c: within(1.5), further_apart: both.filter((c) => Math.abs(c.miner - c.noaa) > 1.5) };
writeFileSync(out, JSON.stringify({ at: new Date().toISOString().slice(0, 19) + "Z", summary, compared }, null, 1) + "\n");
console.log(JSON.stringify(summary));
