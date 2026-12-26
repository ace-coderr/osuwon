import { invalidInput, unavailable, upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher, type SafeResponse } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { keepSeconds, keepUntil } from "../../../packages/geo/src/met.ts";
import { fahrenheit, nearest, otherwiseNamed, parseCoordinates, pickPlaces, wholeRegion, type Place } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const AGENT = "osuwon-almanac/1.0 github.com/ace-coderr/osuwon";
const GEOCODER = "https://photon.komoot.io/api/";
const MET = "https://api.met.no/weatherapi/locationforecast/2.0/compact";
/** Answers kept in this instance, so a repeated question asks nobody. */
const forecasts = new Map<string, { until: number; body: any }>();
const places = new Map<string, Found>();

async function json(url: string, host: string, maxBytes: number, cacheTtl: number, env: Env, seen?: (res: SafeResponse) => void): Promise<any> {
  const res = await safeFetch(url, { allow: [host], timeoutMs: 6_000, maxBytes, cacheTtl, headers: { "user-agent": AGENT, accept: "application/json" }, fetcher: env.FETCHER });
  if (res.status === 429 || res.status === 403) throw unavailable(`${host} is refusing requests just now; try again later`);
  if (res.status !== 200 && res.status !== 203) throw upstreamError(`${host} answered ${res.status}`);
  seen?.(res);
  try {
    return JSON.parse(res.text);
  } catch {
    throw upstreamError(`${host} sent an answer that is not JSON`);
  }
}

interface Found {
  places: Place[];
  region: "country" | "state" | null;
}

async function search(asked: string, lang: "en" | "default", env: Env): Promise<any[]> {
  const get = (q: string) => json(`${GEOCODER}?q=${encodeURIComponent(q)}&limit=15&lang=${lang}`, "photon.komoot.io", 200_000, 86_400, env);
  // The free search now and then fails for one spelling and not another (seen for q=Seattle, while q=seattle answered), so a
  // second try changes the case, which the search itself ignores. A refusal is not asked again.
  const body = await get(asked).catch((error) => {
    if ((error as { code?: string }).code === "unavailable") throw error;
    return get(asked === asked.toLowerCase() ? asked.toUpperCase() : asked.toLowerCase());
  });
  if (!Array.isArray(body?.features)) throw upstreamError("the place search sent an answer in an unknown shape");
  return body.features;
}

async function find(asked: string, env: Env): Promise<Found> {
  const key = asked.toLowerCase();
  const kept = places.get(key);
  if (kept) return kept;
  const features = await search(asked, "en", env);
  const region = wholeRegion(asked, features);
  let matches = region ? [] : pickPlaces(asked, features);
  const top = region ? null : otherwiseNamed(asked, features);
  if (top) {
    // Asked again in local names: if the first city answers to what was asked there, it is the one meant.
    const local = pickPlaces(asked, await search(asked, "default", env))[0];
    const [lon, lat] = top.geometry?.coordinates ?? [];
    if (local && Math.abs(local.latitude - lat) < 0.2 && Math.abs(local.longitude - lon) < 0.2) {
      const english = pickPlaces(String(top.properties.name), [top]);
      matches = [...english, ...matches.filter((m) => !english.some((e) => Math.abs(e.latitude - m.latitude) < 0.2 && Math.abs(e.longitude - m.longitude) < 0.2))];
    }
  }
  const found: Found = { places: matches, region };
  if (places.size > 500) places.clear();
  places.set(key, found);
  return found;
}

async function forecast(lat: number, lon: number, env: Env): Promise<any> {
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const kept = forecasts.get(key);
  if (kept && Date.now() < kept.until) return kept.body;
  let expires = "";
  const body = await json(`${MET}?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`, "api.met.no", 300_000, keepSeconds(lat, lon), env, (res) => (expires = res.expires));
  if (!Array.isArray(body?.properties?.timeseries)) throw upstreamError("MET Norway sent an answer in an unknown shape");
  if (forecasts.size > 200) forecasts.clear();
  forecasts.set(key, { until: keepUntil(lat, lon, expires), body });
  return body;
}

const describe = (p: Place) => [p.name, p.region, p.country].filter((x, i, all) => x && all.indexOf(x) === i).join(", ");

export const miner = createMiner<Env>({
  miner: "osuwon-almanac",
  version: "1.0.0",
  intent: "WEATHER_CHECK_TEMPERATURE",
  path: "/almanac",
  maxBodyBytes: 2_000,
  perMinute: 30,
  deadlineMs: 15_000,
  browser: true,
  health: () => ({ upstreams: ["photon.komoot.io", "api.met.no"] }),
  async answer(params, env) {
    const asked = requireText(params, "location", 100);
    const coordinates = parseCoordinates(asked);
    const looked: Found = coordinates ? { places: [{ name: asked, region: null, country: null, country_code: null, ...coordinates }], region: null } : await find(asked, env);
    const found = looked.places;
    const place = found[0];
    const limits = [
      "The temperature is a value from MET Norway's forecast model for the nearest hour, not a reading of a weather station. Other services can differ by a degree or two.",
      "A place name is matched in full. Where several places share it, the best known is used and the others are listed; add a region or country to choose.",
    ];
    const attribution: Source[] = coordinates ? [] : [{ name: "Photon place search over OpenStreetMap data", url: "https://photon.komoot.io/", licence: "ODbL 1.0, © OpenStreetMap contributors" }];
    if (!place) {
      return {
        inputs: { location: asked },
        sources: attribution,
        method: "Looks the place name up, then reads MET Norway's forecast for its coordinates. No language model.",
        result: { found: false, temperature_c: null, temperature_f: null, time: null, updated_at: null, value_kind: "forecast model", location: null, other_places: [], reason: looked.region ? `"${asked}" is a ${looked.region}, which has no single temperature. Name a town or city in it.` : `No city, town or village named "${asked}" was found, so no temperature is given.` },
        limits,
      };
    }
    const body = await forecast(place.latitude, place.longitude, env);
    const step = nearest(body.properties.timeseries, Date.now());
    if (!step) throw upstreamError("MET Norway has no temperature for this place just now");
    const c = step.temperature;
    const others = found.slice(1, 6);
    return {
      inputs: { location: asked },
      sources: [
        { name: "MET Norway, Locationforecast 2.0", url: `${MET}?lat=${place.latitude.toFixed(4)}&lon=${place.longitude.toFixed(4)}`, date: body.properties.meta?.updated_at, licence: "CC BY 4.0 (also NLOD 2.0); data from The Norwegian Meteorological Institute" },
        ...attribution,
      ],
      method: "Looks the place name up, then reads the air temperature of the hour nearest now from MET Norway's forecast for its coordinates. No language model.",
      result: {
        found: true,
        temperature_c: c,
        temperature_f: fahrenheit(c),
        time: step.time,
        updated_at: body.properties.meta?.updated_at ?? null,
        value_kind: "forecast model",
        location: place,
        other_places: others,
        reason: `${c} °C (${fahrenheit(c)} °F) in ${coordinates ? `the area of ${asked}` : describe(place)} for ${step.time.slice(11, 16)} UTC, from MET Norway's forecast model, not a station reading.${others.length ? ` Other places of that name include ${others.slice(0, 3).map(describe).join("; ")}.` : ""}`,
      },
      limits,
    };
  },
});

export default { fetch: miner.fetch };
