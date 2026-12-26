import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { FIELDS, fromBuoy, fromNws, fromUsgs, fromUsgsLatest, metricFrom, stationFrom, type Net, type Reading, type Station } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const AGENT = "osuwon-sensor/1.0 github.com/ace-coderr/osuwon";
/** Older than this, a reading is not what the sensor says now. */
export const CURRENT_HOURS = 48;
const SOURCES: Record<Net, { name: string; page: (id: string) => string; licence: string }> = {
  nws: { name: "US National Weather Service observations", page: (id) => `https://api.weather.gov/stations/${id}/observations/latest`, licence: "public domain" },
  ndbc: { name: "NOAA National Data Buoy Center", page: (id) => `https://www.ndbc.noaa.gov/station_page.php?station=${id}`, licence: "public domain" },
  usgs: { name: "U.S. Geological Survey water data", page: (id) => `https://waterdata.usgs.gov/monitoring-location/${id}/`, licence: "public domain" },
};
const LIMITS = [
  "The station's own latest reading, as published and not yet quality controlled; it can be revised.",
  `Sensors read: National Weather Service stations (such as KJFK), NDBC buoys (such as 44013) and USGS water gauges (such as 01646500). A reading older than ${CURRENT_HOURS} hours is not given as current.`,
  "Temperature, water temperature, dew point, humidity, wind speed, gust and direction, pressure, wave height, discharge and gage height, where the station measures them.",
  "No private or home sensors.",
];

async function fetchReading(station: Station, key: string, env: Env): Promise<Reading | null> {
  const get = (url: string, extra: { truncate?: boolean; maxBytes?: number; timeoutMs?: number } = {}) =>
    safeFetch(url, { allow: ["api.weather.gov", "www.ndbc.noaa.gov", "waterservices.usgs.gov", "api.waterdata.usgs.gov"], timeoutMs: 8_000, maxBytes: 600_000, cacheTtl: 60, headers: { "user-agent": AGENT, accept: "application/geo+json, application/json, text/plain" }, fetcher: env.FETCHER, ...extra });
  if (station.net === "usgs") {
    // Both of the USGS's services at once; whichever answers first is used.
    const ask = async (url: string, read: (body: any) => Reading | null) => {
      const res = await get(url, { timeoutMs: 14_000 });
      if (res.status !== 200) throw upstreamError(`the USGS service answered ${res.status}`);
      return read(JSON.parse(res.text));
    };
    const tries = [
      ask(`https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&monitoring_location_id=USGS-${station.id}&parameter_code=${key}`, fromUsgsLatest),
      ask(`https://waterservices.usgs.gov/nwis/iv/?format=json&sites=${station.id}&parameterCd=${key}`, fromUsgs),
    ];
    // The first reading either gives. An answer with none counts only when the other has none either, or fails.
    return Promise.any(tries.map(async (attempt) => (await attempt) ?? Promise.reject(new Error("no reading")))).catch(async () => {
      if ((await Promise.allSettled(tries)).some((t) => t.status === "fulfilled")) return null;
      throw upstreamError("neither of the USGS water data services answered");
    });
  }
  const url = station.net === "nws" ? `https://api.weather.gov/stations/${station.id}/observations?limit=24` : `https://www.ndbc.noaa.gov/data/realtime2/${station.id}.txt`;
  // A buoy's file holds 45 days, newest first: the start of it is enough.
  const options = station.net === "ndbc" ? { truncate: true, maxBytes: 30_000 } : {};
  let res = await get(url, options).catch(() => null);
  if (!res || res.status >= 500) res = await get(url, options);
  if (res.status === 404 || res.status === 400) return null;
  if (res.status !== 200) throw upstreamError(`the ${station.net.toUpperCase()} service answered ${res.status}`);
  if (station.net === "ndbc") return fromBuoy(res.text, key);
  try {
    return fromNws(JSON.parse(res.text), key);
  } catch {
    throw upstreamError(`the ${station.net.toUpperCase()} service sent an answer that is not JSON`);
  }
}

export const miner = createMiner<Env>({
  miner: "osuwon-sensor",
  version: "1.0.0",
  intent: "SENSOR_TELEMETRY_VERIFY_GENERAL",
  path: "/sensor",
  maxBodyBytes: 2_000,
  perMinute: 40,
  deadlineMs: 18_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["api.weather.gov", "www.ndbc.noaa.gov", "waterservices.usgs.gov", "api.waterdata.usgs.gov"] }),
  async answer(params, env) {
    const sensorText = requireText(params, "sensor", 120);
    const metricText = requireText(params, "metric", 100);
    const station = stationFrom(sensorText);
    const metric = metricFrom(metricText);
    const inputs = { sensor: sensorText, metric: metricText };
    const method = "Reads the named station's newest published observation that has the measurement asked. No estimate, no interpolation and no language model.";
    const source = station ? [{ name: SOURCES[station.net].name, url: SOURCES[station.net].page(station.id), date: new Date().toISOString().slice(0, 10), licence: SOURCES[station.net].licence }] : [];
    const nothing = (why: string) => ({
      inputs, method, sources: source, limits: LIMITS,
      result: { answer: `No reading is given: ${why}.`, sensor: station?.id ?? sensorText, metric: metric ?? metricText, value: null, unit: null, observed_at: null },
    });
    if (!station) return nothing(`"${sensorText}" is not a station id read here (a weather station such as KJFK, a buoy such as 44013 or a USGS gauge such as 01646500)`);
    if (!metric) return nothing(`"${metricText}" is not a measurement read here`);
    const field = FIELDS[station.net][metric];
    if (!field) return nothing(`${SOURCES[station.net].name} stations do not give ${metric.replace(/_/g, " ")}`);
    const reading = await fetchReading(station, field.key, env);
    if (!reading) return nothing(`station ${station.id} has no published ${metric.replace(/_/g, " ")} now, or there is no such station`);
    const observed = new Date(reading.time).toISOString().slice(0, 19) + "Z";
    const age = Math.round((Date.now() - reading.time) / 60_000);
    if (age > CURRENT_HOURS * 60) return nothing(`station ${station.id}'s last ${metric.replace(/_/g, " ")} reading is from ${observed.slice(0, 10)}, too old to be current`);
    // The USGS calls its gauge's temperature that of the water.
    const what = station.net === "usgs" && metric === "temperature" ? "water_temperature" : metric;
    return {
      inputs, method, sources: source, limits: LIMITS,
      result: {
        answer: `The ${what.replace(/_/g, " ")} at ${reading.name ?? `station ${station.id}`} was ${reading.value} ${field.unit} at ${observed} (${age} minutes ago).`,
        sensor: station.id,
        metric: what,
        value: reading.value,
        unit: field.unit,
        observed_at: observed,
        station_name: reading.name,
        age_minutes: age,
      },
    };
  },
});

export default { fetch: miner.fetch };
