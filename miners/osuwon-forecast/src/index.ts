import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { placeFromText, windowHours } from "../../../packages/geo/src/ask.ts";
import { inWindow, MET_LICENCE, metForecast, spoken } from "../../../packages/geo/src/met.ts";
import { describePlace, findPlace, parseCoordinates, PHOTON_SOURCE, type Place } from "../../../packages/geo/src/place.ts";
import { summarise } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const AGENT = "osuwon-forecast/1.0 github.com/ace-coderr/osuwon";
const LIMITS = [
  "The high and low are the highest and lowest values of MET Norway's forecast model in the window, not station readings or official daily extremes.",
  "MET Norway gives the chance of precipitation only in the Nordic region; elsewhere it is null and the forecast amount in mm is given instead.",
  "The window starts with the current hour. MET Norway's forecast reaches about nine days, in six-hour steps after the first two or three.",
];

/** A question about rain or an umbrella is answered first with yes or no. */
export function lead(text: string, mm: number): string {
  if (/umbrella/i.test(text)) return mm >= 0.5 ? "Yes, take an umbrella. " : "No, an umbrella should not be needed. ";
  if (/\b(?:will it|is it going to|going to) (?:rain|snow)\b|\b(?:rain|snow)\b.*\?/i.test(text)) return mm >= 0.2 ? "Yes, some is forecast. " : "No, none is forecast. ";
  return "";
}

export const miner = createMiner<Env>({
  miner: "osuwon-forecast",
  version: "1.0.0",
  intent: "WEATHER_FORECAST_GENERAL",
  path: "/forecast",
  maxBodyBytes: 2_000,
  perMinute: 30,
  deadlineMs: 15_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["photon.komoot.io", "api.met.no"] }),
  async answer(params, env) {
    const text = requireText(params, "location", 256);
    const hours = windowHours(params.window_hours, text);
    const coordinates = parseCoordinates(text);
    const asked = coordinates ? text : placeFromText(text);
    const looked = coordinates || !asked ? null : await findPlace(asked, AGENT, env.FETCHER);
    const place: Place | undefined = coordinates ? { name: text, region: null, country: null, country_code: null, ...coordinates } : looked?.places[0];
    const inputs = { location: text, window_hours: String(hours) };
    const method = "Finds the point, reads MET Norway's forecast for it and takes the highest and lowest temperature, the rain and the prevailing sky over the window. No language model.";
    const attribution: Source[] = coordinates ? [] : [PHOTON_SOURCE];
    const none = (why: string) => ({
      inputs, method, sources: attribution, limits: LIMITS,
      result: { answer: `No forecast can be given: ${why}`, location: asked || text, when: null, temp_max_c: null, temp_min_c: null, precipitation_probability_pct: null, condition: null, precipitation_mm: null, window_hours: hours, place: null },
    });
    if (!place) return none(!asked ? "the question names no place." : looked?.region ? `${asked} is a ${looked.region}, which has no single forecast; name a town or city in it.` : `no city, town or village named "${asked}" was found.`);
    const forecast = await metForecast(place.latitude, place.longitude, AGENT, env.FETCHER);
    const window = inWindow(forecast.series, hours);
    const s = summarise(window.steps);
    if (s.temp_max_c === null) return none("MET Norway has no temperature for this place in that window.");
    const name = coordinates ? `the area of ${text}` : describePlace(place);
    const rain = s.precipitation_probability_pct === null ? `${s.precipitation_mm} mm of precipitation forecast (no probability is given for this area)` : `${s.precipitation_mm} mm of precipitation forecast, peak chance ${s.precipitation_probability_pct}%`;
    return {
      inputs, method, limits: LIMITS,
      sources: [{ name: "MET Norway, Locationforecast 2.0", url: forecast.url, date: forecast.updatedAt ?? undefined, licence: MET_LICENCE }, ...attribution],
      result: {
        answer: `${lead(text, s.precipitation_mm)}${name} over the next ${hours} hour${hours === 1 ? "" : "s"}: high ${s.temp_max_c} °C, low ${s.temp_min_c} °C${s.condition ? `, ${s.condition}` : ""}, with ${rain}.${window.covered < hours - 1 ? ` The forecast covers only ${Math.round(window.covered)} of those hours.` : ""}`,
        location: coordinates ? text : describePlace(place),
        when: spoken(window, hours),
        temp_max_c: s.temp_max_c,
        temp_min_c: s.temp_min_c,
        precipitation_probability_pct: s.precipitation_probability_pct,
        condition: s.condition,
        precipitation_mm: s.precipitation_mm,
        window_hours: hours,
        place: { name: place.name, region: place.region, country: place.country, country_code: place.country_code, latitude: place.latitude, longitude: place.longitude },
      },
    };
  },
});

export default { fetch: miner.fetch };
