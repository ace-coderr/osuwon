// Which public station and which measurement a request means.

export type Net = "nws" | "ndbc" | "usgs";
export interface Station {
  net: Net;
  id: string;
}

/** A word that can only be an id: a buoy's or gauge's number, or a weather station's four capitals as US and Canadian ones begin. */
const PLAIN_ID = /^-?(\d{5}|\d{8,15})$|^[A-Z]{4}\d$|^[KPTC][A-Z]{3}$/;

export function stationFrom(text: string): Station | null {
  const hinted = /\b(usgs|ndbc|buoy|nws|noaa|metar)\b/i.exec(text)?.[1]?.toLowerCase();
  const rest = text.replace(/\b(usgs|ndbc|nws|noaa|metar|buoy|weather|station|sensor|site|gauge|gage|id|no|number)\b/gi, " ").replace(/[#:.,()]/g, " ").trim().split(/\s+/);
  // Where more words come with it, the id must be unmistakable and the only one.
  const ids = rest.length === 1 ? rest : rest.filter((word) => PLAIN_ID.test(word));
  if (ids.length !== 1) return null;
  const id = ids[0]!.replace(/^-/, "").toUpperCase();
  if (/^\d{8,15}$/.test(id)) return { net: "usgs", id };
  if (/^\d{5}$|^[A-Z]{4}\d$/.test(id)) return { net: "ndbc", id };
  if (/^[A-Z][A-Z0-9]{3}$/.test(id) && hinted !== "buoy" && hinted !== "usgs") return { net: "nws", id };
  return null;
}

export type Metric = "temperature" | "water_temperature" | "dew_point" | "humidity" | "wind_speed" | "wind_gust" | "wind_direction" | "pressure" | "wave_height" | "discharge" | "gage_height";

const METRICS: [RegExp, Metric][] = [
  [/water temp|sea temp|sea surface|^wtmp$/, "water_temperature"], [/dew ?point|^dewp$/, "dew_point"], [/humidity/, "humidity"],
  [/gust/, "wind_gust"], [/wind dir/, "wind_direction"], [/wind/, "wind_speed"], [/pressure|barometer/, "pressure"], [/wave/, "wave_height"],
  [/discharge|stream ?flow|flow rate|^flow$|^00060$/, "discharge"], [/ga(u)?ge height|water level|river (stage|level|height)|^stage$|^00065$/, "gage_height"], [/temp|^atmp$/, "temperature"],
];
export function metricFrom(text: string): Metric | null {
  const t = text.toLowerCase().replace(/_/g, " ").trim();
  return METRICS.find(([re]) => re.test(t))?.[1] ?? null;
}

export interface Field {
  /** The field, column or parameter code at the source. */
  key: string;
  unit: string;
}

export const FIELDS: Record<Net, Partial<Record<Metric, Field>>> = {
  nws: {
    temperature: { key: "temperature", unit: "degC" }, dew_point: { key: "dewpoint", unit: "degC" }, humidity: { key: "relativeHumidity", unit: "%" },
    wind_speed: { key: "windSpeed", unit: "km/h" }, wind_gust: { key: "windGust", unit: "km/h" }, wind_direction: { key: "windDirection", unit: "degrees" }, pressure: { key: "barometricPressure", unit: "hPa" },
  },
  ndbc: {
    temperature: { key: "ATMP", unit: "degC" }, water_temperature: { key: "WTMP", unit: "degC" }, dew_point: { key: "DEWP", unit: "degC" }, wind_speed: { key: "WSPD", unit: "m/s" },
    wind_gust: { key: "GST", unit: "m/s" }, wind_direction: { key: "WDIR", unit: "degrees" }, pressure: { key: "PRES", unit: "hPa" }, wave_height: { key: "WVHT", unit: "m" },
  },
  usgs: { water_temperature: { key: "00010", unit: "degC" }, temperature: { key: "00010", unit: "degC" }, discharge: { key: "00060", unit: "ft3/s" }, gage_height: { key: "00065", unit: "ft" } },
};

export interface Reading {
  value: number;
  time: number;
  name: string | null;
}

/** Newest first: the first row of an NDBC realtime file that has this column. Columns are named in its first line. */
export function fromBuoy(file: string, column: string): Reading | null {
  const lines = file.split("\n");
  const at = lines[0]!.replace("#", "").trim().split(/\s+/).indexOf(column);
  if (at < 0) return null;
  // The last line may be cut off by the size limit, so it is left out.
  for (const line of lines.slice(2, -1)) {
    const cell = line.trim().split(/\s+/);
    const value = Number(cell[at]);
    const time = Date.UTC(Number(cell[0]), Number(cell[1]) - 1, Number(cell[2]), Number(cell[3]), Number(cell[4]));
    if (cell[at] !== "MM" && Number.isFinite(value) && Number.isFinite(time)) return { value, time, name: null };
  }
  return null;
}

export function fromNws(body: any, field: string): Reading | null {
  for (const feature of body?.features ?? []) {
    const p = feature?.properties;
    const value = p?.[field]?.value;
    const time = Date.parse(p?.timestamp);
    if (typeof value !== "number" || !Number.isFinite(time)) continue;
    return { value: field === "barometricPressure" ? Math.round(value) / 100 : Math.round(value * 100) / 100, time, name: p.stationName ?? null };
  }
  return null;
}

/** The newer service's reply: one feature for each of the gauge's series, the newest taken. It carries no station name. */
export function fromUsgsLatest(body: any): Reading | null {
  const all: Reading[] = (body?.features ?? []).map((f: any) => ({ value: f?.properties?.value == null ? NaN : Number(f.properties.value), time: Date.parse(f?.properties?.time), name: null })).filter((r: Reading) => Number.isFinite(r.value) && Number.isFinite(r.time) && r.value !== -999999);
  return all.sort((a, b) => b.time - a.time)[0] ?? null;
}

export function fromUsgs(body: any): Reading | null {
  // A gauge can list several series for one measurement, discontinued ones first: the newest reading of them all is taken.
  let newest: Reading | null = null;
  for (const series of body?.value?.timeSeries ?? []) {
    for (const block of series.values ?? []) {
      const last = block?.value?.at(-1);
      const value = Number(last?.value);
      const time = Date.parse(last?.dateTime);
      if (last && Number.isFinite(value) && value !== Number(series.variable?.noDataValue) && Number.isFinite(time) && !(newest && newest.time >= time)) newest = { value, time, name: series.sourceInfo?.siteName ?? null };
    }
  }
  return newest;
}
