import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { pickPlaces } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

const place = (name: string, kind: string, value: string, lon: number, lat: number, o: { state?: string; code?: string; country?: string } = {}) => ({
  geometry: { coordinates: [lon, lat] },
  properties: { name, type: kind, osm_value: value, state: o.state, countrycode: o.code ?? "XX", country: o.country },
});
const hour = () => new Date(Math.floor(Date.now() / 3600_000) * 3600_000).toISOString().replace(".000", "");
const met = { properties: { meta: { updated_at: "2026-12-24T08:00:00Z" }, timeseries: [{ time: hour(), data: { instant: { details: { air_temperature: -3.5 } } } }] } };

let caller = 0;
const ask = async (query: string, search: (url: string) => unknown, weather: () => Response = () => new Response(JSON.stringify(met))) => {
  const seen: string[] = [];
  const env = { FETCHER: async (url: string) => (seen.push(url), url.includes("met.no") ? weather() : new Response(JSON.stringify({ features: search(url) }))) };
  const res = await worker.fetch(new Request(`https://m.test/almanac?location=${encodeURIComponent(query)}`, { headers: { "cf-connecting-ip": `10.0.1.${++caller}` } }), env);
  return { status: res.status, body: (await res.json()) as any, seen };
};

test("a town is read, in both units, and said to be a model value", async () => {
  const { body } = await ask("Testford", () => [place("Testford", "city", "town", 1, 51, { code: "GB" })]);
  assert.deepEqual([body.result.temperature_c, body.result.temperature_f, body.result.value_kind], [-3.5, 25.7, "forecast model"]);
  assert.match(body.result.reason, /not a station reading/);
  assert.equal(await verifyEnvelope(body), true);
});

test("the qualifier chooses among places of one name, as words or a state code", () => {
  const both = [place("Paris", "city", "city", 2.35, 48.86, { code: "FR", country: "France" }), place("Paris", "city", "town", -95.56, 33.66, { state: "Texas", code: "US" })];
  assert.equal(pickPlaces("Paris", both)[0]!.country_code, "FR");
  assert.equal(pickPlaces("Paris, Texas", both)[0]!.country_code, "US");
  assert.equal(pickPlaces("Paris, TX", both)[0]!.country_code, "US");
  assert.equal(pickPlaces("Paris, il", [place("Paris", "city", "town", 0, 0, { code: "BR", country: "Brazil" })]).length, 0);
});

test("a city listed under another name is not swapped for a hamlet of the name asked", async () => {
  const hamlet = place("München", "district", "hamlet", 13.0, 52.0, { code: "DE" });
  const { body } = await ask("München", (url) => (url.includes("lang=en") ? [place("Munich", "city", "city", 11.58, 48.14, { code: "DE" }), hamlet] : [place("München", "city", "city", 11.58, 48.14, { code: "DE" }), hamlet]));
  assert.deepEqual([body.result.location.name, body.result.location.latitude], ["Munich", 48.14]);
});

test("a country is not answered with a hamlet that shares its name", async () => {
  const { body } = await ask("France", () => [place("France", "country", "country", 2, 46), place("France", "district", "hamlet", 4, 45)]);
  assert.deepEqual([body.result.found, body.result.temperature_c], [false, null]);
  assert.match(body.result.reason, /is a country/);
});

test("nothing matching gives no temperature", async () => {
  const { body } = await ask("Zzq", () => [place("Elsewhere", "city", "village", 1, 1)]);
  assert.deepEqual([body.result.found, body.result.temperature_c], [false, null]);
});

test("a weather service that is down or refusing is an error, not a temperature", async () => {
  for (const code of [500, 403]) {
    const { status, body } = await ask(`${10 + code / 1000},20`, () => [], () => new Response("no", { status: code }));
    assert.ok(status >= 500);
    assert.equal(body.result, undefined);
  }
});

test("a place search that fails for one spelling is asked in another case, and a refusal is not asked again", async () => {
  for (const [status, calls, code] of [[521, 2, 200], [429, 1, 503]] as const) {
    const asked: string[] = [], town = `Retryton ${status}`;
    const env = { FETCHER: async (url: string) => {
      if (url.includes("met.no")) return new Response(JSON.stringify(met));
      asked.push(url);
      return url.includes("q=Retryton") ? new Response("down", { status }) : new Response(JSON.stringify({ features: [place(town, "city", "town", 1, 51)] }));
    } };
    const res = await worker.fetch(new Request(`https://m.test/almanac?location=${encodeURIComponent(town)}`, { headers: { "cf-connecting-ip": `10.0.9.${status % 200}` } }), env);
    assert.deepEqual([res.status, asked.length], [code, calls]);
  }
});
