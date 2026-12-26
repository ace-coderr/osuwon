import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { placeFromText, windowHours } from "../../../packages/geo/src/ask.ts";
import { inWindow, MET_LICENCE, metForecast, spoken } from "../../../packages/geo/src/met.ts";
import { describePlace, findPlace, parseCoordinates, PHOTON_SOURCE, type Place } from "../../../packages/geo/src/place.ts";
import { measure, scoreStorm, stormAlerts, type Alert, type Level } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const AGENT = "osuwon-storm/1.0 github.com/ace-coderr/osuwon";
const US = new Set(["US", "PR", "GU", "VI", "AS", "MP"]);
const LIMITS = [
  "The score is our own rule over public forecasts (published in the miner's SPEC.md), not an official warning. For safety decisions follow your national weather service.",
  "MET Norway gives gusts and thunder probability only in the Nordic region; elsewhere they are null and the score rests on sustained wind and rain, plus official alerts in the United States.",
  "The window starts with the current hour. MET Norway's forecast reaches about nine days, in six-hour steps after the first two or three.",
];
const OPENING: Record<Level, string> = { LOW: "No storm is expected", MODERATE: "There is a moderate storm risk", HIGH: "Yes, there is a high storm risk", SEVERE: "Yes, there is a severe storm risk" };
const DRIVER: Record<string, string> = { wind: "the forecast wind", gust: "the forecast gusts", rain: "the forecast rain", thunder: "the chance of thunder", official_alerts: "an official National Weather Service alert" };

/** Official alerts in force at a point, or null where the US National Weather Service does not cover it or cannot be read. */
async function officialAlerts(place: Place, env: Env): Promise<{ features: any[] | null; note: string | null }> {
  try {
    const res = await safeFetch(`https://api.weather.gov/alerts/active?point=${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`, { allow: ["api.weather.gov"], timeoutMs: 5_000, maxBytes: 600_000, cacheTtl: 300, headers: { "user-agent": AGENT, accept: "application/geo+json" }, fetcher: env.FETCHER });
    if (res.status === 400) return { features: null, note: null };
    const features = res.status === 200 ? JSON.parse(res.text)?.features : null;
    if (Array.isArray(features)) return { features, note: null };
  } catch {
    // Fall through: the forecast still answers.
  }
  return { features: null, note: "Official alerts could not be read just now, so the score rests on the forecast alone." };
}

export const miner = createMiner<Env>({
  miner: "osuwon-storm",
  version: "1.0.0",
  intent: "STORM_ALERT_GENERAL",
  path: "/storm",
  maxBodyBytes: 2_000,
  perMinute: 30,
  deadlineMs: 15_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["photon.komoot.io", "api.met.no", "api.weather.gov"] }),
  async answer(params, env) {
    const text = requireText(params, "location", 256);
    const hours = windowHours(params.window_hours, text);
    const coordinates = parseCoordinates(text);
    const asked = coordinates ? text : placeFromText(text);
    const looked = coordinates || !asked ? null : await findPlace(asked, AGENT, env.FETCHER);
    const place: Place | undefined = coordinates ? { name: text, region: null, country: null, country_code: null, ...coordinates } : looked?.places[0];
    const inputs = { location: text, window_hours: String(hours) };
    const method = "Finds the point, reads MET Norway's forecast for it and, in the United States, the National Weather Service's active alerts, and applies the published scoring rule. No language model.";
    const attribution: Source[] = coordinates ? [] : [PHOTON_SOURCE];
    if (!place) {
      const why = !asked ? "The question names no place." : looked?.region ? `${asked} is a ${looked.region}, which has no single storm risk; name a town or city in it.` : `No city, town or village named "${asked}" was found.`;
      return {
        inputs, method, sources: attribution, limits: LIMITS,
        result: { answer: `No storm risk can be given: ${why}`, location: asked || text, risk_score: null, risk_level: null, peak_gust_kmh: null, precipitation_mm: null, window: null, window_hours: hours, place: null, components: null, official_alerts: null },
      };
    }
    const nws = coordinates || US.has(place.country_code ?? "") ? officialAlerts(place, env) : Promise.resolve({ features: null, note: null });
    const [forecast, official] = await Promise.all([metForecast(place.latitude, place.longitude, AGENT, env.FETCHER), nws]);
    const window = inWindow(forecast.series, hours);
    const m = measure(window.steps);
    const alerts: Alert[] | null = official.features && stormAlerts(official.features, Date.now(), window.end);
    const scored = scoreStorm(m, alerts ?? []);
    const name = coordinates ? `the area of ${text}` : describePlace(place);
    const details = [`sustained wind up to ${m.wind_kmh} km/h`, m.gust_kmh === null ? "no gust forecast for this area" : `gusts up to ${m.gust_kmh} km/h`, `${m.rain_total_mm} mm of precipitation`];
    if (alerts?.length) details.push(`official alerts: ${[...new Set(alerts.map((a) => a.event))].join(", ")}`);
    else if (alerts) details.push("no official storm alert");
    return {
      inputs, method, limits: LIMITS,
      sources: [
        { name: "MET Norway, Locationforecast 2.0", url: forecast.url, date: forecast.updatedAt ?? undefined, licence: MET_LICENCE },
        ...(alerts ? [{ name: "US National Weather Service, active alerts", url: "https://api.weather.gov/alerts/active", licence: "public domain, open data" }] : []),
        ...attribution,
      ],
      result: {
        answer: `${OPENING[scored.risk_level]} in ${name} over the next ${hours} hour${hours === 1 ? "" : "s"}: risk ${scored.risk_score} of 1 (${scored.risk_level}), set by ${DRIVER[scored.driver]}, with ${details.join(", ")}.${official.note ? ` ${official.note}` : ""}${window.covered < hours - 1 ? ` The forecast covers only ${Math.round(window.covered)} of those hours.` : ""}`,
        location: coordinates ? text : describePlace(place),
        risk_score: scored.risk_score,
        risk_level: scored.risk_level,
        peak_gust_kmh: m.gust_kmh,
        precipitation_mm: m.rain_total_mm,
        window: spoken(window, hours),
        window_hours: hours,
        place: { name: place.name, region: place.region, country: place.country, country_code: place.country_code, latitude: place.latitude, longitude: place.longitude },
        components: scored.components,
        official_alerts: alerts,
      },
    };
  },
});

export default { fetch: miner.fetch };
