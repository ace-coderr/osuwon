# Osuwon Weather Record

Gives the high temperature actually recorded near a place on a past day, naming the station and its distance.

- **Intent:** `WEATHER_FORECAST_VERIFY_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-weather.ace-won.workers.dev/weather`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/weather/

## Try it

```bash
curl -s "https://osuwon-weather.ace-won.workers.dev/weather?location=New%20York&date=2025-07-01"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "The recorded high for New York, United States on 2025-07-01 was 31.7 °C, at NY CITY CENTRAL PARK, NY US (USW00094728), 8 km away.",
  "location": "New York, United States",
  "date": "2025-07-01",
  "temp_max_c": 31.7,
  "temp_min_c": 22.2,
  "precipitation_mm": 10.9,
  "condition": "precipitation recorded",
  "station_id": "USW00094728",
  "station_name": "NY CITY CENTRAL PARK, NY US",
  "station_distance_km": 8,
  "station_source_flag": "W",
  "place": {
    "latitude": 40.7127,
    "longitude": -74.006
  }
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-weather.ace-won.workers.dev/weather?location=London&date=2027-06-01"
```

Answers `HTTP 200` with `temp_max_c: null` and why: the day is not over, the place is not found, or no station within 80 km has a usable record.

## What it adds to the Intent

Other miners on this Intent return measured station values too, and some use reanalysis (a model's reconstruction). This one gives one station's recorded high with its name, distance and NOAA source mark, and no figure where there is none. We did not call the others.

## Sources and licences

- [NOAA GHCN-Daily](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily) through NCEI's access services, CC0 1.0
- [Photon](https://photon.komoot.io/) place search over OpenStreetMap data, ODbL 1.0, © OpenStreetMap contributors

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- One station's value, which can differ from the exact spot.
- Recorded values only; a day not yet reported has no figure, and airport stations report days to weeks late.
- ECA&D values, much of Europe's, are not used: their terms allow non-commercial use only.
- A station's day runs on its own observing schedule.
- No second source is compared: NOAA's record is the one read.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-weather/test/*.test.ts
```

6 of 6 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 20 of 20; the same cases run again 20 of 20; new cases 10 of 10; after a further fix, a third set 10 of 10. Results: [evidence/b2](../../evidence/b2/)
- [Cases](../../tools/unseen-e/weather.json) and [the scorer](../../tools/unseen-e/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-weather
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file to register with Telegraph
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all miners

All miners: [the repository](../../README.md).
