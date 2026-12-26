import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { describePlace, findPlace, parseCoordinates, PHOTON_SOURCE, type Place } from "../../../packages/geo/src/place.ts";
import { dayFrom, distanceKm, isAirport, isVolunteer, nearest, placeAsked, rank, type Reading } from "./logic.ts";
import { airportDay, airportsNear, ARCHIVE_SOURCE } from "./reports.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const AGENT = "osuwon-weather/1.0 github.com/ace-coderr/osuwon";
const NCEI = "https://www.ncei.noaa.gov/access/services";
/** A station further than this is not the weather of the place asked. */
export const WITHIN_KM = 80;
const LIMITS = [
  `The high recorded at one station, named with its distance, no further than ${WITHIN_KM} km. It can differ from the high at the exact spot asked.`,
  "A recorded value, not a forecast: a day that is not over has no figure.",
  "Where NOAA's daily record has no usable value nearby, the figure is the highest of an airport's weather reports that day: a peak between two reports can be a little higher, and a day with reports in fewer than 8 hours, or fewer than 2 in the afternoon, gives no figure.",
  "Not used: values NOAA marked as failing its quality check, ECA&D's (non-commercial only) and, outside the United States, NOAA's summaries of synoptic messages, one limited by its terms and one found wrong.",
  "A US volunteer station is read once a day, often in the morning, so its high can be that of the day before: one is used only where no airport is at work within range, and the answer says so.",
];
const found = new Map<string, Reading>();

async function get(url: string, env: Env): Promise<any> {
  // A station search over a wide, crowded area runs to about a megabyte.
  const ask = () => safeFetch(url, { allow: ["www.ncei.noaa.gov"], timeoutMs: 11_000, maxBytes: 3_000_000, cacheTtl: 86_400, headers: { "user-agent": AGENT }, fetcher: env.FETCHER });
  let res = await ask().catch(() => null);
  if (!res || res.status >= 500) res = await ask();
  if (res.status !== 200) throw upstreamError(`NOAA answered ${res.status}`);
  try {
    return JSON.parse(res.text);
  } catch {
    throw upstreamError("NOAA sent an answer that is not JSON");
  }
}

interface Station {
  id: string;
  name: string;
  km: number;
  from: string;
  to: string;
}
export type Recorded = { reading: Reading } | { waiting: Station } | { unanswered: true } | null;

/**
 * The stations in a box around the place. NOAA's search is asked without a date: with one it leaves stations out that do
 * hold the day, so their first and last days are compared here.
 */
async function stations(latitude: number, longitude: number, reach: number, env: Env): Promise<Station[]> {
  const up = reach / 111, across = reach / (111 * Math.max(0.2, Math.cos((latitude * Math.PI) / 180)));
  const box = [latitude + up, longitude - across, latitude - up, longitude + across].map((x) => x.toFixed(4)).join(",");
  const search = await get(`${NCEI}/search/v1/data?dataset=daily-summaries&bbox=${box}&dataTypes=TMAX&limit=1000`, env);
  return (search.results ?? [])
    .map((r: any) => ({ id: String(r.stations?.[0]?.id ?? ""), name: String(r.stations?.[0]?.name ?? r.stations?.[0]?.id ?? ""), km: distanceKm(latitude, longitude, r.location?.coordinates?.[1], r.location?.coordinates?.[0]), from: String(r.startDate ?? "").slice(0, 10), to: String(r.endDate ?? "").slice(0, 10) }))
    .filter((s: Station) => /^[A-Z0-9]{11}$/.test(s.id) && s.km <= WITHIN_KM);
}

/** How near an airport must be to be taken before a station of NOAA's further than 25 km. */
const NEAR_KM = 40;

/**
 * The high for the day from the best record: NOAA's daily record within about 25 km, then an airport's reports within 40,
 * then NOAA within 80, then an airport within 80. A volunteer station read in the morning comes last.
 */
export async function recorded(latitude: number, longitude: number, day: string, env: Env): Promise<Recorded> {
  const key = `${latitude},${longitude},${day}`;
  const kept = found.get(key);
  if (kept !== undefined) return { reading: kept };
  const keep = (reading: Reading) => {
    // A day with a figure does not change; one without may be reported later, and is asked again.
    if (found.size > 500) found.clear();
    found.set(key, reading);
    return { reading };
  };
  // An airport station that reported within the two months before the day is still at work.
  const lately = new Date(Date.parse(day) - 60 * 86_400_000).toISOString().slice(0, 10);
  let morning: Reading | null = null;
  let airport: Station | null = null;
  let failed: unknown = null;
  const reports = airportsNear(latitude, longitude, WITHIN_KM);
  const daily = async (reach: number): Promise<Reading | null> => {
    const near = await stations(latitude, longitude, reach, env);
    airport ??= near.filter((s) => isAirport(s.id) && s.from <= day && s.to >= lately).sort((a, b) => a.km - b.km)[0] ?? null;
    const ids = near
      .filter((s) => s.from <= day && s.to >= day)
      .sort((a, b) => rank({ station_id: a.id, distance_km: a.km, morning_read: isVolunteer(a.id) }) - rank({ station_id: b.id, distance_km: b.km, morning_read: isVolunteer(b.id) }) || a.km - b.km)
      .slice(0, 25)
      .map((s) => s.id);
    if (!ids.length) return null;
    const rows = await get(`${NCEI}/data/v1?dataset=daily-summaries&stations=${ids.join(",")}&startDate=${day}&endDate=${day}&dataTypes=TMAX,TMIN,PRCP&units=metric&includeAttributes=1&includeStationName=true&includeStationLocation=1&format=json`, env);
    return nearest(Array.isArray(rows) ? rows : [], latitude, longitude, WITHIN_KM);
  };
  // NOAA's record and the airports' reports take turns; either failing does not stop the other.
  const steps = [
    () => daily(25),
    () => airportDay(reports.filter((a) => a.km <= NEAR_KM), day, AGENT, env.FETCHER),
    () => daily(WITHIN_KM),
    () => airportDay(reports.filter((a) => a.km > NEAR_KM), day, AGENT, env.FETCHER),
  ];
  for (const step of steps) {
    const reading = await step().catch((error) => { failed = error; return null; });
    if (reading && !reading.morning_read) return keep(reading);
    morning ??= reading;
  }
  if (failed) return { unanswered: true };
  if (airport) return { waiting: airport };
  return morning ? keep(morning) : null;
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
  health: () => ({ upstreams: ["www.ncei.noaa.gov", "mesonet.agron.iastate.edu", "photon.komoot.io"] }),
  async answer(params, env) {
    const text = requireText(params, "location", 300);
    const dateText = requireText(params, "date", 100);
    const day = dayFrom(dateText);
    const inputs = { location: text, date: dateText };
    const method = `Finds the place, then reads NOAA's GHCN-Daily records and, where they have no usable value near it, the airport weather reports archived by the Iowa Environmental Mesonet, within ${WITHIN_KM} km. No forecast and no language model.`;
    const coordinates = parseCoordinates(text);
    const asked = coordinates ? text : placeAsked(text);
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
    const got = await recorded(place.latitude, place.longitude, day, env);
    const fromReports = got !== null && "reading" in got && got.reading.reports !== undefined;
    const sources = [
      fromReports ? { ...ARCHIVE_SOURCE, date: day } : { name: "NOAA NCEI, Global Historical Climatology Network daily (GHCN-Daily)", url: "https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily", date: day, licence: "CC0 1.0" },
      ...(coordinates ? [] : [{ ...PHOTON_SOURCE, date: today }]),
    ];
    if (got && "unanswered" in got) return nothing(`a weather archive did not answer, so ${day} near ${where} could not be read in full; ask again in a moment`, where, sources);
    if (got && "waiting" in got) return nothing(`${got.waiting.name} (${got.waiting.id}), ${Math.round(got.waiting.km)} km from ${where}, has not reported ${day} to NOAA yet; its record there runs to ${got.waiting.to}`, where, sources);
    if (!got) return nothing(`no station within ${WITHIN_KM} km of ${where} has a high for ${day} that may be used; NOAA's record has none, and no airport there reported enough of the day`, where, sources);
    const reading = got.reading;
    const { temp_max_c, temp_min_c, precipitation_mm, station_id, station_name, distance_km, source_flag, morning_read } = reading;
    const condition = precipitation_mm === null ? null : precipitation_mm > 0 ? "precipitation recorded" : "no precipitation recorded";
    const station_source = fromReports ? "Airport weather reports, Iowa Environmental Mesonet" : "NOAA GHCN-Daily";
    const said = fromReports
      ? `from ${reading.reports} airport weather reports archived by Iowa State University's Iowa Environmental Mesonet`
      : "in NOAA's daily record";
    return {
      inputs, method, sources, limits: LIMITS,
      result: {
        answer: `The recorded high for ${where} on ${day} was ${temp_max_c} °C, at ${station_name} (${station_id}), ${distance_km} km away, ${said}.${morning_read ? " That is a volunteer station, often read in the morning, so this may be the high of the day before." : ""}`,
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
        station_source,
        place: { latitude: place.latitude, longitude: place.longitude },
      },
    };
  },
});

export default { fetch: miner.fetch };
