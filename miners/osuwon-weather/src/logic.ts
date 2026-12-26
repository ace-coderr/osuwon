import { findDates } from "../../../packages/core/src/text.ts";

/** 2025/7/1 and 2025-07-01T00:00:00Z are the day 2025-07-01. A day written 07/01/2025 is left: it could be either of two. */
const yearFirst = (text: string) => text.replace(/\b(\d{4})([-/])(\d{1,2})\2(\d{1,2})(?:[T ]\d\d:\d\d[\d:.]*(?:Z|[+-]\d\d:?\d\d)?)?\b/g, (_, y, __, m, d) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`);

/** The words of a question without its date, so that what is left names the place. */
export function withoutDates(text: string): string {
  let t = yearFirst(text);
  for (const found of findDates(t)) t = t.replace(found.text, " ");
  return t.replace(/\byesterday\b/gi, " ").replace(/\b(?:on|for)\s*(?=[?!.]*\s*$)/i, "").replace(/\s+([?!.,])/g, "$1").replace(/\s+/g, " ").replace(/[ ,]+$/, "").trim();
}

/** The day asked about, as YYYY-MM-DD: a written date, or "yesterday". Null when the words name no single day. */
export function dayFrom(text: string, now = new Date()): string | null {
  if (/^\s*yesterday\s*$/i.test(text)) return new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
  if (/^\s*today\s*$/i.test(text)) return now.toISOString().slice(0, 10);
  const found = findDates(yearFirst(text));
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
  /** A volunteer station not known to be read after noon: its "daily high" is often that of the day before. */
  morning_read: boolean;
}

/** US cooperative stations (USC) and volunteer rain gauges (US1). US airport stations are USW and run midnight to midnight. */
export const isVolunteer = (id: string) => id.startsWith("USC") || id.startsWith("US1");
export const isAirport = (id: string) => id.startsWith("USW");
/** An airport station this near is taken before any other. */
const AIRPORT_KM = 40;

/** Lower is better: a near airport, then any station that records the calendar day, then a morning-read one. */
export const rank = (s: { station_id: string; distance_km: number; morning_read: boolean }) => (isAirport(s.station_id) && s.distance_km <= AIRPORT_KM ? 0 : s.morning_read ? 2 : 1);

/**
 * A value of one day from GHCN-Daily, or null when it may not be used: missing, failed NOAA's quality check, or taken from
 * ECA&D (source flag E), which limits its values to non-commercial use. The attributes are "measurement,quality,source".
 */
export function usable(value: unknown, attributes: unknown): { value: number; source: string } | null {
  const [, quality = "", source = ""] = String(attributes ?? "").split(",");
  const n = Number(value);
  return value === undefined || String(value).trim() === "" || !Number.isFinite(n) || quality !== "" || source === "E" || source === "" ? null : { value: n, source };
}

/** The best station of these rows that has a usable high: by rank, then the nearest. */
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
      // The fourth attribute is the hour of observation, where NOAA gives one.
      morning_read: isVolunteer(String(row.STATION)) && !(String(row.TMAX_ATTRIBUTES ?? "").split(",")[3]! >= "1200"),
    });
  }
  return found.sort((a, b) => rank(a) - rank(b) || a.distance_km - b.distance_km)[0] ?? null;
}
