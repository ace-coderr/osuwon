import { findDates } from "../../../packages/core/src/text.ts";

/** The day asked about, as YYYY-MM-DD: a written date, or "yesterday". Null when the words name no single day. */
export function dayFrom(text: string, now = new Date()): string | null {
  if (/^\s*yesterday\s*$/i.test(text)) return new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
  if (/^\s*today\s*$/i.test(text)) return now.toISOString().slice(0, 10);
  const found = findDates(text);
  return new Set(found.map((d) => d.iso)).size === 1 ? found[0]!.iso : null;
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = Math.PI / 180;
  const h = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export interface Reading {
  station_id: string;
  station_name: string;
  distance_km: number;
  temp_max_c: number;
  temp_min_c: number | null;
  precipitation_mm: number | null;
  source_flag: string;
}

/**
 * A value of one day from GHCN-Daily, or null when it may not be used: missing, failed NOAA's quality check, or taken from
 * ECA&D (source flag E), which limits its values to non-commercial use. The attributes are "measurement,quality,source".
 */
export function usable(value: unknown, attributes: unknown): { value: number; source: string } | null {
  const [, quality = "", source = ""] = String(attributes ?? "").split(",");
  const n = Number(value);
  return value === undefined || String(value).trim() === "" || !Number.isFinite(n) || quality !== "" || source === "E" || source === "" ? null : { value: n, source };
}

/** The nearest station of these rows that has a usable high. */
export function nearest(rows: any[], latitude: number, longitude: number, within: number): Reading | null {
  const found: Reading[] = [];
  for (const row of rows) {
    const high = usable(row.TMAX, row.TMAX_ATTRIBUTES);
    const distance = distanceKm(latitude, longitude, Number(row.LATITUDE), Number(row.LONGITUDE));
    if (!high || !(distance <= within)) continue;
    found.push({
      station_id: String(row.STATION),
      station_name: String(row.NAME ?? row.STATION).replace(/\s+/g, " ").trim(),
      distance_km: Math.round(distance * 10) / 10,
      temp_max_c: high.value,
      temp_min_c: usable(row.TMIN, row.TMIN_ATTRIBUTES)?.value ?? null,
      precipitation_mm: usable(row.PRCP, row.PRCP_ATTRIBUTES)?.value ?? null,
      source_flag: high.source,
    });
  }
  return found.sort((a, b) => a.distance_km - b.distance_km)[0] ?? null;
}
