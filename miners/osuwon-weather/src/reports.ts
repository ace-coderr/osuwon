// The second record of a day's high: the weather reports (METAR) that airports send, as archived by the Iowa
// Environmental Mesonet of Iowa State University, which states its materials are public domain.
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { safeFetch } from "../../../packages/core/src/safefetch.ts";
import { distanceKm, type Reading } from "./logic.ts";
import { CELLS, ZONES } from "./stations.ts";

export const ARCHIVE = "https://mesonet.agron.iastate.edu";
export const ARCHIVE_SOURCE = { name: "Airport weather reports (METAR), archived by the Iowa Environmental Mesonet of Iowa State University", url: `${ARCHIVE}/request/download.phtml`, licence: "public domain" };

export interface Airport {
  id: string;
  name: string;
  km: number;
  zone: string;
}

/** The airport stations within so many kilometres, the nearest first. */
export function airportsNear(latitude: number, longitude: number, within: number): Airport[] {
  const up = within / 111, across = Math.min(180, within / (111 * Math.max(0.05, Math.cos((latitude * Math.PI) / 180))));
  const out: Airport[] = [];
  const cells = new Set<string>();
  for (let la = Math.floor((latitude - up) / 5); la <= Math.floor((latitude + up) / 5); la++)
    for (let x = longitude - across; ; x = Math.min(x + 5, longitude + across)) {
      cells.add(`${la},${Math.floor((((x + 540) % 360) - 180) / 5)}`);
      if (x >= longitude + across) break;
    }
  for (const cell of cells)
    for (const line of CELLS[cell]?.split("\n") ?? []) {
      const [id, , lat, lon, zone, name] = line.split("|");
      const km = distanceKm(latitude, longitude, Number(lat), Number(lon));
      if (km <= within) out.push({ id: id!, name: name!, km, zone: ZONES[Number(zone)]! });
    }
  return out.sort((a, b) => a.km - b.km);
}

/** Enough of the day to have caught its high: reports in 8 different hours, 2 of them from 11:00 to 16:59. */
export const HOURS_NEEDED = 8;
const AFTERNOON_NEEDED = 2;

/**
 * A station's high and low from the day's report lines ("station,valid,tmpf", local time), or null when too little of the
 * day was reported. A single highest value far above every other hour's is taken for a faulty report and left out.
 */
export function dayOf(lines: string[], station: string, day: string): { high: number; low: number; reports: number } | null {
  const rows: { hour: number; c: number }[] = [];
  for (const line of lines) {
    const [id, valid = "", tmpf = ""] = line.split(",");
    const f = Number(tmpf);
    if (id !== station || !valid.startsWith(day) || tmpf.trim() === "" || !Number.isFinite(f) || f < -130 || f > 140) continue;
    rows.push({ hour: Number(valid.slice(11, 13)), c: Math.round(((f - 32) * 50) / 9) / 10 });
  }
  const hours = new Set(rows.map((r) => r.hour));
  if (hours.size < HOURS_NEEDED || [...hours].filter((h) => h >= 11 && h <= 16).length < AFTERNOON_NEEDED) return null;
  const top = rows.reduce((a, b) => (b.c > a.c ? b : a));
  const rest = rows.filter((r) => r.hour !== top.hour).map((r) => r.c);
  const kept = top.c - Math.max(...rest) > 6 ? rows.filter((r) => r.c !== top.c) : rows;
  return { high: Math.max(...kept.map((r) => r.c)), low: Math.min(...kept.map((r) => r.c)), reports: kept.length };
}

/** The next calendar day, for a range that ends before it. */
const after = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * The day at the nearest of these airports that reported enough of it. The archive allows one request a second from an
 * address, so the nearest three are asked for at once. Throws when the archive does not answer.
 */
export async function airportDay(airports: Airport[], day: string, agent: string, fetcher?: Fetcher): Promise<Reading | null> {
  const near = airports.slice(0, 3);
  if (!near.length) return null;
  const part = (d: string, n: 1 | 2) => `year${n}=${d.slice(0, 4)}&month${n}=${Number(d.slice(5, 7))}&day${n}=${Number(d.slice(8, 10))}`;
  const url = `${ARCHIVE}/cgi-bin/request/asos.py?${near.map((a) => `station=${a.id}`).join("&")}&data=tmpf&${part(day, 1)}&${part(after(day), 2)}&tz=${encodeURIComponent(near[0]!.zone)}&format=onlycomma&report_type=3&report_type=4`;
  const ask = () => safeFetch(url, { allow: ["mesonet.agron.iastate.edu"], timeoutMs: 8_000, maxBytes: 300_000, cacheTtl: 86_400, headers: { "user-agent": agent }, fetcher });
  let res = await ask().catch(() => null);
  if (!res || res.status === 429 || res.status >= 500) {
    await new Promise((r) => setTimeout(r, 1200));
    res = await ask();
  }
  if (res.status !== 200 || !res.text.startsWith("station,valid,tmpf")) throw new Error(`the archive answered ${res.status}`);
  const lines = res.text.split("\n");
  for (const airport of near) {
    const got = dayOf(lines, airport.id, day);
    if (!got) continue;
    return {
      station_id: airport.id, station_name: airport.name, distance_km: Math.round(airport.km * 10) / 10,
      temp_max_c: got.high, temp_min_c: got.low, precipitation_mm: null, source_flag: "METAR", morning_read: false, reports: got.reports,
    };
  }
  return null;
}
