import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { levelOf, measure, scale, scoreStorm, stormAlerts, WIND } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

const hour = (i: number) => new Date(Math.floor(Date.now() / 3600_000) * 3600_000 + i * 3600_000).toISOString();
const series = (wind: number, mm: number, gust?: number) =>
  Array.from({ length: 30 }, (_, i) => ({ time: hour(i), data: { instant: { details: { wind_speed: wind, ...(gust !== undefined && { wind_speed_of_gust: gust }) } }, next_1_hours: { details: { precipitation_amount: mm } } } }));
const met = (s: unknown) => new Response(JSON.stringify({ properties: { meta: { updated_at: "2026-12-26T04:00:00Z" }, timeseries: s } }));
const town = (name: string, code: string, lat: number, lon: number) => new Response(JSON.stringify({ features: [{ geometry: { coordinates: [lon, lat] }, properties: { name, type: "city", osm_value: "city", countrycode: code, country: code } }] }));

let caller = 0;
const ask = async (query: string, fake: (url: string) => Response) => {
  const res = await worker.fetch(new Request(`https://m.test/storm?${query}`, { headers: { "cf-connecting-ip": `10.0.2.${++caller}` } }), { FETCHER: async (url: string) => fake(url) });
  return { status: res.status, body: (await res.json()) as any };
};

test("the published scale gives its four values at its four marks", () => {
  assert.deepEqual([0, 39, 62, 89, 118, 500].map((v) => scale(v, WIND)), [0, 0.25, 0.5, 0.75, 1, 1]);
  assert.deepEqual([0.2499, 0.25, 0.5, 0.75].map(levelOf), ["LOW", "MODERATE", "HIGH", "SEVERE"]);
});

test("the score is the largest part, and a gust not given is left out", () => {
  const m = measure(series(5, 0).slice(0, 24).map((s) => ({ time: Date.parse(s.time), length: 1, inside: 1, data: s.data })));
  assert.deepEqual([m.wind_kmh, m.gust_kmh, m.rain_total_mm], [18, null, 0]);
  const calm = scoreStorm(m, []);
  assert.deepEqual([calm.driver, calm.components.gust, calm.risk_level], ["wind", null, "LOW"]);
  const warned = scoreStorm(m, stormAlerts([{ properties: { event: "Tornado Watch", severity: "Extreme", onset: hour(1), ends: hour(5) } }], Date.now(), Date.parse(hour(24))));
  assert.deepEqual([warned.risk_score, warned.driver], [0.6, "official_alerts"]);
});

test("only storm alerts that overlap the window count", () => {
  const p = (event: string, onset: number, ends: number) => ({ properties: { event, severity: "Severe", onset: hour(onset), ends: hour(ends) } });
  const found = stormAlerts([p("Winter Storm Warning", 1, 8), p("Flood Warning", 30, 40), p("High Wind Warning", -8, -1), p("Air Quality Alert", 1, 8)], Date.now(), Date.parse(hour(24)));
  assert.deepEqual(found.map((a) => [a.event, a.score]), [["Winter Storm Warning", 0.75]]);
});

test("a town abroad: flat fields, no gust, no alerts asked, and the hash holds", async () => {
  const seen: string[] = [];
  const { body } = await ask("location=Stormtown", (url) => (seen.push(url), url.includes("met.no") ? met(series(20, 1)) : town("Stormtown", "NG", 6.5, 3.4)));
  assert.deepEqual([body.risk_score, body.risk_level, body.peak_gust_kmh, body.precipitation_mm, body.window_hours, body.official_alerts], [0.5926, "HIGH", null, 24, 24, null]);
  assert.match(body.answer, /^Yes, there is a high storm risk in Stormtown/);
  assert.equal(seen.filter((u) => u.includes("weather.gov")).length, 0);
  assert.equal(await verifyEnvelope(body), true);
});

test("inside the United States an official warning raises the score, and a failed alert service is said", async () => {
  const alerts = () => new Response(JSON.stringify({ features: [{ properties: { event: "Blizzard Warning", severity: "Extreme", onset: hour(0), ends: hour(10) } }] }));
  const one = await ask("location=Alertville", (url) => (url.includes("met.no") ? met(series(3, 0)) : url.includes("weather.gov") ? alerts() : town("Alertville", "US", 40.7, -74)));
  assert.deepEqual([one.body.risk_score, one.body.risk_level, one.body.official_alerts.length], [0.9, "SEVERE", 1]);
  const two = await ask("location=Quietville", (url) => (url.includes("met.no") ? met(series(3, 0)) : url.includes("weather.gov") ? new Response("no", { status: 500 }) : town("Quietville", "US", 35, -90)));
  assert.deepEqual([two.body.official_alerts, two.body.risk_level], [null, "LOW"]);
  assert.match(two.body.answer, /Official alerts could not be read/);
});

test("an unknown place is a 200 with no score, and a bad window a 400", async () => {
  const none = await ask("location=Nowhereton", () => new Response(JSON.stringify({ features: [] })));
  assert.deepEqual([none.status, none.body.risk_score, none.body.risk_level], [200, null, null]);
  assert.equal((await ask("location=London&window_hours=999", () => new Response("{}"))).status, 400);
});
