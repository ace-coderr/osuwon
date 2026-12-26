import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { placeFromText } from "../../../packages/geo/src/ask.ts";
import { describePlace, findPlace, parseCoordinates, PHOTON_SOURCE, type Place } from "../../../packages/geo/src/place.ts";
import { dayFrom, distanceKm, nearest, type Reading } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const AGENT = "osuwon-weather/1.0 github.com/ace-coderr/osuwon";
const NCEI = "https://www.ncei.noaa.gov/access/services";
/** A station further than this is not the weather of the place asked. */
export const WITHIN_KM = 80;
const LIMITS = [
  `The high recorded at one station, named with its distance, no further than ${WITHIN_KM} km. It can differ from the high at the exact spot asked.`,
  "A recorded value, not a forecast: a day that is not over, or not yet reported to NOAA, has no figure. Reports arrive days to weeks late, later outside the United States.",
  "Values NOAA marked as failing its quality check are not used, nor values from ECA&D (much of Europe), whose terms allow non-commercial use only; some places therefore have no usable station.",
  "Each station's day runs on its own observing schedule, so it is not always midnight to midnight.",
];
const found = new Map<string, Reading | null>();

async function get(url: string, env: Env): Promise<any> {
  const ask = () => safeFetch(url, { allow: ["www.ncei.noaa.gov"], timeoutMs: 11_000, maxBytes: 1_500_000, cacheTtl: 86_400, headers: { "user-agent": AGENT }, fetcher: env.FETCHER });
  let res = await ask().catch(() => null);
  if (!res || res.status >= 500) res = await ask();
  if (res.status !== 200) throw upstreamError(`NOAA answered ${res.status}`);
  try {
    return JSON.parse(res.text);
  } catch {
    throw upstreamError("NOAA sent an answer that is not JSON");
  }
}

/** The nearest station with a high for the day: first in a box of about 30 km each way, then of about 80. */
export async function recorded(latitude: number, longitude: number, day: string, env: Env): Promise<Reading | null> {
  const key = `${latitude},${longitude},${day}`;
  const kept = found.get(key);
  if (kept !== undefined) return kept;
  let reading: Reading | null = null;
  for (const reach of [30, WITHIN_KM]) {
    const up = reach / 111, across = reach / (111 * Math.max(0.2, Math.cos((latitude * Math.PI) / 180)));
    const box = [latitude + up, longitude - across, latitude - up, longitude + across].map((x) => x.toFixed(4)).join(",");
    const search = await get(`${NCEI}/search/v1/data?dataset=daily-summaries&bbox=${box}&startDate=${day}T00:00:00&endDate=${day}T23:59:59&dataTypes=TMAX&limit=100`, env);
    const ids: string[] = (search.results ?? [])
      .map((r: any) => ({ id: String(r.stations?.[0]?.id ?? ""), km: distanceKm(latitude, longitude, r.location?.coordinates?.[1], r.location?.coordinates?.[0]) }))
      .filter((s: { id: string; km: number }) => /^[A-Z0-9]{11}$/.test(s.id) && s.km <= WITHIN_KM)
      .sort((a: { km: number }, b: { km: number }) => a.km - b.km)
      .slice(0, 20)
      .map((s: { id: string }) => s.id);
    if (!ids.length) continue;
    const rows = await get(`${NCEI}/data/v1?dataset=daily-summaries&stations=${ids.join(",")}&startDate=${day}&endDate=${day}&dataTypes=TMAX,TMIN,PRCP&units=metric&includeAttributes=1&includeStationName=true&includeStationLocation=1&format=json`, env);
    reading = nearest(Array.isArray(rows) ? rows : [], latitude, longitude, WITHIN_KM);
    if (reading) break;
  }
  // A day with a figure does not change; one without may be reported later, and is asked again.
  if (reading) {
    if (found.size > 500) found.clear();
    found.set(key, reading);
  }
  return reading;
}

export const miner = createMiner<Env>({
  miner: "osuwon-weather",
  version: "1.0.0",
  intent: "WEATHER_FORECAST_VERIFY_GENERAL",
  path: "/weather",
  maxBodyBytes: 2_000,
  perMinute: 30,
  deadlineMs: 26_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["www.ncei.noaa.gov", "photon.komoot.io"] }),
  async answer(params, env) {
    const text = requireText(params, "location", 300);
    const dateText = requireText(params, "date", 100);
    const day = dayFrom(dateText);
    const inputs = { location: text, date: dateText };
    const method = `Finds the place, then reads NOAA's GHCN-Daily records and takes the nearest station, within ${WITHIN_KM} km, with a usable high for that day. No forecast and no language model.`;
    const coordinates = parseCoordinates(text);
    const asked = coordinates ? text : placeFromText(text);
    const nothing = (why: string, where: string, sources: { name: string; url: string; date: string; licence: string }[] = []) => ({
      inputs, method, sources, limits: LIMITS,
      result: { answer: `No recorded high is given: ${why}.`, location: where, date: day ?? dateText, temp_max_c: null, temp_min_c: null, precipitation_mm: null, condition: null, station_id: null, station_name: null, station_distance_km: null },
    });
    const today = new Date().toISOString().slice(0, 10);
    if (!day) return nothing(`"${dateText}" does not name one day; write it as 2026-07-04`, text);
    if (day >= today) return nothing(`${day} is not over, so nothing has been recorded for it`, text);

    const looked = coordinates || !asked ? null : await findPlace(asked, AGENT, env.FETCHER);
    const place: Place | undefined = coordinates ? { name: text, region: null, country: null, country_code: null, ...coordinates } : looked?.places[0];
    if (!place) return nothing(!asked ? "the question names no place" : looked?.region ? `${asked} is a ${looked.region}, which has no single temperature; name a town or city in it` : `no city, town or village named "${asked}" was found`, asked || text, coordinates ? [] : [{ ...PHOTON_SOURCE, date: today }]);
    const where = coordinates ? text : describePlace(place);
    const reading = await recorded(place.latitude, place.longitude, day, env);
    const sources = [
      { name: "NOAA NCEI, Global Historical Climatology Network daily (GHCN-Daily)", url: "https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily", date: day, licence: "CC0 1.0" },
      ...(coordinates ? [] : [{ ...PHOTON_SOURCE, date: today }]),
    ];
    if (!reading) return nothing(`no station within ${WITHIN_KM} km of ${where} has a high for ${day} that may be used; it may not be reported yet`, where, sources);
    const { temp_max_c, temp_min_c, precipitation_mm, station_id, station_name, distance_km, source_flag } = reading;
    const condition = precipitation_mm === null ? null : precipitation_mm > 0 ? "precipitation recorded" : "no precipitation recorded";
    return {
      inputs, method, sources, limits: LIMITS,
      result: {
        answer: `The recorded high for ${where} on ${day} was ${temp_max_c} °C, at ${station_name} (${station_id}), ${distance_km} km away.`,
        location: where,
        date: day,
        temp_max_c,
        temp_min_c,
        precipitation_mm,
        condition,
        station_id,
        station_name,
        station_distance_km: distance_km,
        station_source_flag: source_flag,
        place: { latitude: place.latitude, longitude: place.longitude },
      },
    };
  },
});

export default { fetch: miner.fetch };
