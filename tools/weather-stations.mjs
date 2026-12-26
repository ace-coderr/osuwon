// Writes miners/osuwon-weather/src/stations.ts from the airport stations the Iowa Environmental Mesonet lists as reporting.
// Run: node tools/weather-stations.mjs
import { writeFileSync } from "node:fs";

const URL_ = "https://mesonet.agron.iastate.edu/geojson/network/AZOS.geojson";
let list = null;
for (let i = 0; !list && i < 12; i++) {
  try { list = await (await fetch(URL_, { signal: AbortSignal.timeout(150_000) })).json(); } catch { await new Promise((r) => setTimeout(r, 20_000)); }
}
if (!list) throw new Error("the station list could not be read");
const zones = [], cells = new Map();
let kept = 0;
for (const f of list.features) {
  const p = f.properties, [lon, lat] = f.geometry?.coordinates ?? [];
  if (!p.online || p.archive_end || !p.tzname || !Number.isFinite(lat) || !Number.isFinite(lon) || !/^[A-Z0-9]{3,8}$/.test(p.sid) || !/^[A-Z0-9_]+ASOS$/.test(p.network)) continue;
  let zone = zones.indexOf(p.tzname);
  if (zone < 0) zone = zones.push(p.tzname) - 1;
  const key = `${Math.floor(lat / 5)},${Math.floor(lon / 5)}`;
  const name = String(p.sname ?? p.sid).replace(/[|\n;]+/g, " ").replace(/\s+/g, " ").trim();
  cells.set(key, [...(cells.get(key) ?? []), [p.sid, p.network, +lat.toFixed(3), +lon.toFixed(3), zone, name].join("|")]);
  kept++;
}
const out = `// Written by tools/weather-stations.mjs on ${new Date().toISOString().slice(0, 10)}: ${kept} airport stations reporting then, from the
// Iowa Environmental Mesonet (public domain). One line a station: id|network|latitude|longitude|zone|name, in cells of 5 degrees.
export const ZONES = ${JSON.stringify(zones)};
export const CELLS: Record<string, string> = {
${[...cells.keys()].sort().map((k) => `${JSON.stringify(k)}: ${JSON.stringify(cells.get(k).sort().join("\n"))},`).join("\n")}
};
`;
writeFileSync(new URL("../miners/osuwon-weather/src/stations.ts", import.meta.url), out);
console.log(kept, "stations,", zones.length, "zones,", out.length, "bytes");
