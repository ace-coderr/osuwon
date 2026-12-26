// MET Norway's forecast for a point, and the part of it that falls in a window.
import { unavailable, upstreamError } from "../../core/src/errors.ts";
import { safeFetch, type Fetcher } from "../../core/src/safefetch.ts";

const MET = "https://api.met.no/weatherapi/locationforecast/2.0/complete";
export const MET_LICENCE = "CC BY 4.0 (also NLOD 2.0); data from MET Norway, The Norwegian Meteorological Institute";
const HOUR = 3_600_000;

export interface Forecast {
  series: any[];
  updatedAt: string | null;
  url: string;
}

const kept = new Map<string, { until: number; forecast: Forecast }>();

/** MET Norway asks that an identical request is not repeated within 30 minutes in the Nordic region, or 3 hours elsewhere. */
export const keepSeconds = (latitude: number, longitude: number) => (latitude >= 54 && latitude <= 81 && longitude >= -30 && longitude <= 35 ? 1800 : 10_800);

/** Until when an answer is kept: that long, or to the time in its `Expires` header if that is later, as its terms also ask. */
export const keepUntil = (latitude: number, longitude: number, expires: string, now = Date.now()) => Math.max(now + keepSeconds(latitude, longitude) * 1000, Date.parse(expires) || 0);

export async function metForecast(latitude: number, longitude: number, agent: string, fetcher?: Fetcher): Promise<Forecast> {
  const url = `${MET}?lat=${latitude.toFixed(4)}&lon=${longitude.toFixed(4)}`;
  const hit = kept.get(url);
  if (hit && Date.now() < hit.until) return hit.forecast;
  const seconds = keepSeconds(latitude, longitude);
  const res = await safeFetch(url, { allow: ["api.met.no"], timeoutMs: 6_000, maxBytes: 300_000, cacheTtl: seconds, headers: { "user-agent": agent, accept: "application/json" }, fetcher });
  if (res.status === 429 || res.status === 403) throw unavailable("api.met.no is refusing requests just now; try again later");
  if (res.status !== 200 && res.status !== 203) throw upstreamError(`api.met.no answered ${res.status}`);
  let body: any;
  try {
    body = JSON.parse(res.text);
  } catch {
    throw upstreamError("MET Norway sent an answer that is not JSON");
  }
  const series = body?.properties?.timeseries;
  if (!Array.isArray(series) || !series.length) throw upstreamError("MET Norway sent an answer in an unknown shape");
  const forecast = { series, updatedAt: body.properties.meta?.updated_at ?? null, url };
  if (kept.size > 200) kept.clear();
  kept.set(url, { until: keepUntil(latitude, longitude, res.expires), forecast });
  return forecast;
}

export interface Step {
  time: number;
  /** Hours from this step to the next in MET Norway's series: 1 at first, 6 further out. */
  length: number;
  /** Hours of it that fall inside the window. */
  inside: number;
  data: any;
}

export interface Window {
  start: number;
  end: number;
  steps: Step[];
  /** Hours of the window the forecast reaches. */
  covered: number;
}

/** The window starts with the current hour and lasts `hours`. */
export function inWindow(series: any[], hours: number, now = Date.now()): Window {
  const start = Math.floor(now / HOUR) * HOUR, end = start + hours * HOUR;
  const steps: Step[] = [];
  for (let i = 0; i < series.length; i++) {
    const time = Date.parse(series[i].time);
    const next = i + 1 < series.length ? Date.parse(series[i + 1].time) : time + (series[i].data?.next_6_hours ? 6 * HOUR : HOUR);
    if (next <= start || time >= end) continue;
    steps.push({ time, length: (next - time) / HOUR, inside: (Math.min(next, end) - Math.max(time, start)) / HOUR, data: series[i].data });
  }
  return { start, end, steps, covered: steps.reduce((t, s) => t + s.inside, 0) };
}

/** The forecast block that describes a step: the next hour where steps are hourly, otherwise the next six. */
export const ahead = (step: Step) => (step.length <= 1 ? step.data.next_1_hours : step.data.next_6_hours);

/** Precipitation forecast for the part of a step inside the window, in mm. */
export const rainIn = (step: Step) => (ahead(step)?.details?.precipitation_amount ?? 0) * (step.inside / (step.length <= 1 ? 1 : 6));

export const spoken = (w: Window, hours: number) => `the next ${hours} hour${hours === 1 ? "" : "s"}, ${new Date(w.start).toISOString().slice(0, 16).replace("T", " ")} to ${new Date(w.end).toISOString().slice(0, 16).replace("T", " ")} UTC`;

export const round = (x: number, places = 1) => Math.round(x * 10 ** places) / 10 ** places;
