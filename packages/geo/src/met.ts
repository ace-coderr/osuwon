// MET Norway's forecast for a point, asked as its terms ask (https://api.met.no/doc/TermsOfService), and the part that falls in a window.
import { unavailable, upstreamError } from "../../core/src/errors.ts";
import { safeFetch, type Fetcher } from "../../core/src/safefetch.ts";

const MET = "https://api.met.no/weatherapi/locationforecast/2.0";
export const MET_LICENCE = "CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ (also NLOD 2.0, https://data.norge.no/nlod/en/2.0/); data from MET Norway, The Norwegian Meteorological Institute; figures worked out from it are ours";
const HOUR = 3_600_000;

export interface Forecast {
  series: any[];
  updatedAt: string | null;
  url: string;
}

const kept = new Map<string, { until: number; body: any; lastModified: string }>();

/** MET Norway asks that an identical request is not repeated within 30 minutes in the Nordic region, or 3 hours elsewhere. */
export const keepSeconds = (latitude: number, longitude: number) => (latitude >= 54 && latitude <= 81 && longitude >= -30 && longitude <= 35 ? 1800 : 10_800);

/** Until when an answer is kept: that long, or to the time in its `Expires` header if that is later, as its terms also ask. */
export const keepUntil = (latitude: number, longitude: number, expires: string, now = Date.now()) => Math.max(now + keepSeconds(latitude, longitude) * 1000, Date.parse(expires) || 0);

/** A coordinate cut, not rounded, to the 4 decimals MET Norway accepts. */
export const cut4 = (x: number) => (Math.trunc(Math.round(x * 1e8) / 1e4) / 1e4).toFixed(4);

/**
 * One MET Norway product for a point. The copy held is used until its `Expires` time or the product's interval, whichever is
 * later; then it is asked for with `If-Modified-Since`, and a 304 means the copy is still the forecast.
 */
export async function metGet(product: "compact" | "complete", latitude: number, longitude: number, agent: string, fetcher?: Fetcher): Promise<{ url: string; body: any }> {
  const url = `${MET}/${product}?lat=${cut4(latitude)}&lon=${cut4(longitude)}`;
  const hit = kept.get(url);
  if (hit && Date.now() < hit.until) return { url, body: hit.body };
  const headers: Record<string, string> = { "user-agent": agent, accept: "application/json" };
  if (hit?.lastModified) headers["if-modified-since"] = hit.lastModified;
  const res = await safeFetch(url, { allow: ["api.met.no"], timeoutMs: 6_000, maxBytes: 300_000, cacheTtl: keepSeconds(latitude, longitude), headers, fetcher });
  if (res.status === 304 && hit) {
    hit.until = keepUntil(latitude, longitude, res.expires);
    return { url, body: hit.body };
  }
  if (res.status === 429 || res.status === 403) throw unavailable("api.met.no is refusing requests just now; try again later");
  if (res.status !== 200 && res.status !== 203) throw upstreamError(`api.met.no answered ${res.status}`);
  if (res.status === 203) console.warn(`api.met.no answered 203: the ${product} product is being retired`);
  let body: any;
  try {
    body = JSON.parse(res.text);
  } catch {
    throw upstreamError("MET Norway sent an answer that is not JSON");
  }
  if (!Array.isArray(body?.properties?.timeseries) || !body.properties.timeseries.length) throw upstreamError("MET Norway sent an answer in an unknown shape");
  if (kept.size > 200) kept.clear();
  kept.set(url, { until: keepUntil(latitude, longitude, res.expires), body, lastModified: res.lastModified });
  return { url, body };
}

export async function metForecast(latitude: number, longitude: number, agent: string, fetcher?: Fetcher): Promise<Forecast> {
  const { url, body } = await metGet("complete", latitude, longitude, agent, fetcher);
  return { series: body.properties.timeseries, updatedAt: body.properties.meta?.updated_at ?? null, url };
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
