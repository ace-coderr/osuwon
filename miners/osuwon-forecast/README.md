# Osuwon Forecast

Gives the high and low temperature, rain and prevailing sky for a place over the next 1 to 240 hours.

- **Intent:** `WEATHER_FORECAST_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-forecast.ace-won.workers.dev/forecast`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/forecast/

## Try it

```bash
curl -s "https://osuwon-forecast.ace-won.workers.dev/forecast?location=Accra"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "Accra, Greater Accra Region, Ghana over the next 24 hours: high 33.1 °C, low 25 °C, rain, with 17.7 mm of precipitation forecast (no probability is given for this area).",
  "location": "Accra, Greater Accra Region, Ghana",
  "when": "the next 24 hours, 2026-12-26 05:00 to 2026-12-27 05:00 UTC",
  "temp_max_c": 33.1,
  "temp_min_c": 25,
  "precipitation_probability_pct": null,
  "condition": "rain"
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-forecast.ace-won.workers.dev/forecast?location=India"
```

Answers `HTTP 200` with `null` temperatures and the reason: name a town or city in the country.

## What it adds to the Intent

Most miners here read Open-Meteo; a few, like this one, read MET Norway. This one says when MET Norway has no chance of rain for a place instead of computing one. It is alternative supply. Our [Almanac](../osuwon-almanac/) gives the temperature now; this gives the range and rain ahead.

## Sources and licences

- MET Norway, Locationforecast 2.0: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), also [NLOD 2.0](https://data.norge.no/nlod/en/2.0/); data from MET Norway, The Norwegian Meteorological Institute
- Photon place search: OpenStreetMap data, ODbL 1.0, © OpenStreetMap contributors

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- A forecast model's values, not station readings; far hours are in 6-hour steps.
- The chance of precipitation is given in the Nordic region only; elsewhere it is `null`.
- A country or region is not answered: name a town or city.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-forecast/test/*.test.ts
```

4 of 4 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first score 18 of 20 (fc01–fc20), then 12 of 12 on new cases after fixing place search. Results: [evidence/b1](../../evidence/b1/)
- [Cases](../../tools/unseen-d/forecast.json) and [the scorer](../../tools/unseen-d/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-forecast
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner. `index.ts` takes the request; the work is in `logic.ts`
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file to register with Telegraph
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all miners

All miners: [the repository](../../README.md).
