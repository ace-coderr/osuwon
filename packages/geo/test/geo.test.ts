import { test } from "node:test";
import assert from "node:assert/strict";
import { placeFromText, windowHours } from "../src/ask.ts";
import { cut4, inWindow, keepSeconds, keepUntil, metGet, rainIn } from "../src/met.ts";
import { countryMeant, findPlace } from "../src/place.ts";

test("the place is read out of a whole question, and everyday names are known", () => {
  assert.equal(placeFromText("Is there a hurricane risk in New Orleans this week?"), "New Orleans");
  assert.equal(placeFromText("Will there be a storm in Karachi tomorrow?"), "Karachi");
  assert.equal(placeFromText("What's the high and low in Cairo over the next 3 days?"), "Cairo");
  assert.equal(placeFromText("Do I need an umbrella in Dublin tomorrow?"), "Dublin");
  assert.equal(placeFromText("weather forecast for the city of Leeds on Friday"), "Leeds");
  assert.equal(placeFromText("Miami storm risk?"), "Miami");
  assert.equal(placeFromText("Stoke-on-Trent"), "Stoke-on-Trent");
  assert.equal(placeFromText("Paris, Texas"), "Paris, Texas");
  assert.equal(placeFromText("NYC"), "New York");
  assert.equal(placeFromText("Bombay today"), "Mumbai");
});

test("the window comes from the parameter, then from the words, then is a day", () => {
  assert.equal(windowHours("48", "London"), 48);
  assert.equal(windowHours(undefined, "London"), 24);
  assert.equal(windowHours(undefined, "rain in London tomorrow"), 48);
  assert.equal(windowHours(undefined, "London over the next 3 days"), 72);
  assert.equal(windowHours(undefined, "London this week"), 168);
  assert.equal(windowHours(undefined, "next 30 days in London"), 240);
  assert.equal(windowHours(undefined, "London this weekend", new Date("2026-12-26T10:00:00Z")), 38);
  for (const bad of ["0", "241", "3.5", "soon"]) assert.throws(() => windowHours(bad, "London"), /whole number/);
});

test("a window takes the part of each step that falls inside it", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 26, h)).toISOString();
  const series = [
    { time: at(10), data: { instant: { details: {} }, next_1_hours: { details: { precipitation_amount: 2 } } } },
    { time: at(11), data: { instant: { details: {} }, next_6_hours: { details: { precipitation_amount: 6 } } } },
    { time: at(17), data: { instant: { details: {} }, next_6_hours: { details: { precipitation_amount: 60 } } } },
  ];
  const w = inWindow(series, 3, Date.parse(at(10)) + 1_000_000);
  assert.deepEqual(w.steps.map((s) => [s.length, s.inside]), [[1, 1], [6, 2]]);
  assert.equal(w.steps.reduce((t, s) => t + rainIn(s), 0), 4);
  assert.equal(w.covered, 3);
});

test("the Nordic region is asked again sooner than the rest of the world", () => {
  assert.equal(keepSeconds(59.91, 10.75), 1800);
  assert.equal(keepSeconds(6.45, 3.39), 10_800);
});

test("coordinates are cut to 4 decimals, not rounded", () => {
  assert.deepEqual([cut4(59.913868), cut4(-0.18704999), cut4(1.0001), cut4(10), cut4(-0.00001)], ["59.9138", "-0.1870", "1.0001", "10.0000", "0.0000"]);
});

test("a MET Norway copy is used until it is due, then asked for with If-Modified-Since, and a 304 keeps it", async (t) => {
  const start = Date.parse("2026-12-27T10:00:00Z");
  t.mock.timers.enable({ apis: ["Date"], now: start });
  const sent: (string | undefined)[] = [];
  const body = { properties: { timeseries: [{ time: "2026-12-27T10:00:00Z", data: {} }] } };
  const fetcher = async (_url: string, init: any) => {
    sent.push(init.headers["if-modified-since"]);
    return sent.length === 1
      ? Response.json(body, { headers: { "last-modified": "Sun, 27 Dec 2026 09:30:00 GMT", expires: "Sun, 27 Dec 2026 10:20:00 GMT" } })
      : new Response(null, { status: 304, headers: { expires: "Sun, 27 Dec 2026 13:40:00 GMT" } });
  };
  const get = () => metGet("compact", 12.34567, 8.7, "test", fetcher);
  assert.equal((await get()).url.endsWith("compact?lat=12.3456&lon=8.7000"), true);
  t.mock.timers.setTime(start + 2 * 3_600_000);
  await get();
  assert.equal(sent.length, 1);
  t.mock.timers.setTime(start + 3.1 * 3_600_000);
  assert.deepEqual((await get()).body, body);
  assert.deepEqual(sent, [undefined, "Sun, 27 Dec 2026 09:30:00 GMT"]);
});

test("a country's name means the country, unless a city inside it shares the name", () => {
  const f = (name: string, type: string, value: string, countrycode: string) => ({ properties: { name, type, osm_value: value, countrycode } });
  assert.equal(countryMeant("Brazil", [f("Brazil", "country", "country", "BR"), f("Brazil", "city", "city", "US")]), true);
  assert.equal(countryMeant("Singapore", [f("Singapore", "country", "country", "SG"), f("Singapore", "city", "city", "SG")]), false);
  assert.equal(countryMeant("Brazil, Indiana", [f("Brazil", "city", "city", "US")]), false);
});

test("a place search that fails for one address is asked again at another", async () => {
  const asked: string[] = [];
  const town = { geometry: { coordinates: [3.4, 6.5] }, properties: { name: "Retryville", type: "city", osm_value: "city", countrycode: "NG", country: "Nigeria" } };
  const found = await findPlace("Retryville", "test", async (url) => {
    asked.push(url);
    return url.includes("q=Retryville") ? new Response("down", { status: 521 }) : Response.json({ features: [town] });
  });
  assert.equal(found.places[0]?.name, "Retryville");
  assert.equal(new Set(asked).size, 2);
});

test("a MET Norway answer is kept 30 minutes in the Nordic region, 3 hours elsewhere, or until it expires if that is later", () => {
  const now = Date.parse("2026-12-26T12:00:00Z");
  assert.equal(keepUntil(59.9, 10.7, "", now) - now, 30 * 60_000);
  assert.equal(keepUntil(6.45, 3.39, "Sat, 26 Dec 2026 12:20:00 GMT", now) - now, 3 * 3_600_000);
  assert.equal(keepUntil(6.45, 3.39, "Sat, 26 Dec 2026 16:00:00 GMT", now) - now, 4 * 3_600_000);
});
