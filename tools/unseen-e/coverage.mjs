// The weather miner's coverage of 40 cities at four ages. Arguments: output file, base URL.
import { writeFileSync } from "node:fs";
import { CITIES, DATES } from "./cities.mjs";
const [out, base = "https://osuwon-weather.ace-won.workers.dev/weather"] = process.argv.slice(2);
const rows = [];
for (const [continent, city] of CITIES) for (const [age, date] of DATES) {
  const url = `${base}?${new URLSearchParams({ location: city, date })}`;
  let body = null, status = 0;
  for (let i = 0; i < 4; i++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(45_000) }); status = r.status; body = await r.json(); if (r.status === 200) break; } catch { status = 0; }
    await new Promise((s) => setTimeout(s, status === 429 ? 30_000 : 4000));
  }
  rows.push({ continent, city, age, date, status, temp_max_c: body?.temp_max_c ?? null, station: body?.station_name ?? null, station_id: body?.station_id ?? null, km: body?.station_distance_km ?? null, source: body?.station_source ?? null });
  writeFileSync(out, JSON.stringify(rows, null, 1) + "\n");
  await new Promise((s) => setTimeout(s, 1900));
}
console.log(DATES.map(([age]) => `${age}: ${rows.filter((r) => r.age === age && r.temp_max_c !== null).length}/${CITIES.length}`).join(" | "), "| all:", rows.filter((r) => r.temp_max_c !== null).length, "of", rows.length);
