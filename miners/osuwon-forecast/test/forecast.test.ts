import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { lead } from "../src/index.ts";
import { kindOf, summarise } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

const step = (temp: number, symbol: string, mm: number, chance?: number, length = 1) => ({
  time: 0, length, inside: length,
  data: { instant: { details: { air_temperature: temp } }, [length > 1 ? "next_6_hours" : "next_1_hours"]: { summary: { symbol_code: symbol }, details: { precipitation_amount: mm, ...(chance !== undefined && { probability_of_precipitation: chance }) } } },
});

test("symbol codes are read for sky, rain and thunder", () => {
  assert.deepEqual(kindOf("lightrainshowers_day"), { sky: null, wet: "rain", thunder: false });
  assert.deepEqual(kindOf("heavysnowandthunder"), { sky: null, wet: "snow", thunder: true });
  assert.deepEqual(kindOf("partlycloudy_night"), { sky: "partly cloudy", wet: null, thunder: false });
});

test("a dry window is named by its sky, a wet one by what falls, and no chance is invented", () => {
  const dry = summarise([step(10, "cloudy", 0), step(14, "fair_day", 0), step(12, "cloudy", 0)]);
  assert.deepEqual([dry.temp_max_c, dry.temp_min_c, dry.condition, dry.precipitation_probability_pct], [14, 10, "cloudy", null]);
  const wet = summarise([step(10, "cloudy", 0, 20), step(9, "rain", 2, 80)]);
  assert.deepEqual([wet.condition, wet.precipitation_mm, wet.precipitation_probability_pct], ["rain", 2, 80]);
});

test("an umbrella question is answered first", () => {
  assert.match(lead("Do I need an umbrella in Dublin?", 3), /^Yes, take an umbrella/);
  assert.match(lead("Will it rain in Dublin?", 0), /^No, none is forecast/);
  assert.equal(lead("Dublin", 3), "");
});

test("the answer is flat, covers the window asked and verifies", async () => {
  const hour = (i: number) => new Date(Math.floor(Date.now() / 3600_000) * 3600_000 + i * 3600_000).toISOString();
  const series = Array.from({ length: 60 }, (_, i) => ({ time: hour(i), data: { instant: { details: { air_temperature: i < 24 ? 20 + (i % 5) : 40 } }, next_1_hours: { summary: { symbol_code: "cloudy" }, details: { precipitation_amount: 0 } } } }));
  const env = { FETCHER: async (url: string) => new Response(JSON.stringify(url.includes("met.no") ? { properties: { meta: {}, timeseries: series } } : { features: [{ geometry: { coordinates: [3.4, 6.5] }, properties: { name: "Forecastville", type: "city", osm_value: "city", countrycode: "NG", country: "Nigeria" } }] })) };
  const res = await worker.fetch(new Request("https://m.test/forecast?location=Forecastville", { headers: { "cf-connecting-ip": "10.0.3.1" } }), env);
  const body = (await res.json()) as any;
  assert.deepEqual([body.temp_max_c, body.temp_min_c, body.condition, body.precipitation_probability_pct, body.location], [24, 20, "cloudy", null, "Forecastville, Nigeria"]);
  assert.match(body.answer, /high 24 °C, low 20 °C/);
  assert.equal(await verifyEnvelope(body), true);
});
