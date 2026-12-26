import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { fromBuoy, fromUsgs, metricFrom, stationFrom } from "../src/logic.ts";

test("stations and measurements are recognised by their id and name", () => {
  assert.deepEqual(["KJFK", "NDBC buoy 44013", "USGS 01646500", "USGS-01646500", "SISW1"].map((t) => stationFrom(t)), [
    { net: "nws", id: "KJFK" }, { net: "ndbc", id: "44013" }, { net: "usgs", id: "01646500" }, { net: "usgs", id: "01646500" }, { net: "ndbc", id: "SISW1" },
  ]);
  for (const text of ["my thermostat", "12", "the sensor in the hall", "KJFK or KSFO"]) assert.equal(stationFrom(text), null, text);
  assert.deepEqual(["NOAA station KJFK (New York)", "buoy 44013 off Boston", "USGS gauge 01646500 on the Potomac"].map((t) => stationFrom(t)?.id), ["KJFK", "44013", "01646500"]);
  assert.equal(metricFrom("river level"), "gage_height");
  assert.deepEqual(["water temperature", "Temperature", "wind_speed", "wind gust", "streamflow", "gauge height", "dew point", "radiation"].map(metricFrom), ["water_temperature", "temperature", "wind_speed", "wind_gust", "discharge", "gage_height", "dew_point", null]);
});

const stamp = (ms: number) => new Date(ms).toISOString();
const buoyFile = (when: number) => {
  const d = new Date(when);
  const t = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()].join(" ");
  return `#YY  MM DD hh mm WVHT WTMP\n#yr  mo dy hr mn m degC\n${t} MM 9.1\n${t} 1.1 9.0\n${t} 1.3 8\n`;
};

test("a missing value is skipped, not read as zero", () => {
  assert.equal(fromBuoy(buoyFile(Date.now()), "WVHT")?.value, 1.1);
  assert.equal(fromBuoy(buoyFile(Date.now()), "ATMP"), null);
});

let caller = 0;
const ask = async (sensor: string, metric: string, fetcher: unknown) => {
  const res = await worker.fetch(new Request(`https://m.test/sensor?${new URLSearchParams({ sensor, metric })}`, { headers: { "cf-connecting-ip": `10.6.0.${++caller}` } }), { FETCHER: fetcher } as any);
  return { status: res.status, body: (await res.json()) as any };
};

test("the newest reading is given with its time and unit; an old one is not called current", async () => {
  const now = Date.now();
  const nws = async () => new Response(JSON.stringify({ features: [{ properties: { timestamp: stamp(now), barometricPressure: { value: null } } }, { properties: { timestamp: stamp(now - 600_000), barometricPressure: { value: 101_761 } } }] }));
  const r = await ask("KORD", "pressure", nws);
  assert.deepEqual([r.body.value, r.body.unit, r.body.sensor, r.body.age_minutes], [1017.61, "hPa", "KORD", 10]);
  const usgs = async () => new Response(JSON.stringify({ value: { timeSeries: [{ sourceInfo: { siteName: "A RIVER" }, variable: { noDataValue: -999999 }, values: [{ value: [{ value: "24.3", dateTime: "2019-10-01T12:15:00.000-04:00" }] }] }] } }));
  const old = await ask("USGS 01646500", "water temperature", usgs);
  assert.deepEqual([old.status, old.body.value], [200, null]);
  assert.match(old.body.answer, /2019-10-01/);
});

test("a discontinued series listed first does not hide the current one", () => {
  const block = (dateTime: string, value: string) => ({ value: [{ dateTime, value }] });
  const reading = fromUsgs({ value: { timeSeries: [{ sourceInfo: { siteName: "A river" }, values: [block("2019-10-01T12:15:00.000-04:00", "24.3"), block("2026-12-26T10:50:00.000-05:00", "7.4")] }] } });
  assert.deepEqual([reading?.value, reading?.time], [7.4, Date.parse("2026-12-26T15:50:00Z")]);
});

test("a gauge is read from whichever USGS service answers", async () => {
  const newer = async (url: string) =>
    url.includes("api.waterdata") ? new Response(JSON.stringify({ features: [{ properties: { value: "7.84", time: stamp(Date.now() - 3_600_000) } }, { properties: { value: "7.9", time: stamp(Date.now() - 600_000) } }] })) : new Response("slow", { status: 503 });
  const r = await ask("09380000", "gage height", newer);
  assert.deepEqual([r.status, r.body.value, r.body.unit], [200, 7.9, "ft"]);
  assert.equal((await ask("09380000", "discharge", async () => new Response("down", { status: 503 }))).status, 502);
});

test("a station that does not exist, or does not measure it, gets no value", async () => {
  const gone = async () => new Response("Not Found", { status: 404 });
  for (const [sensor, metric] of [["41001", "wave height"], ["KJFK", "wave height"], ["KJFK", "radiation"], ["my house", "temperature"]] as const) {
    const r = await ask(sensor, metric, gone);
    assert.deepEqual([r.status, r.body.value], [200, null], `${sensor} ${metric}`);
  }
});
