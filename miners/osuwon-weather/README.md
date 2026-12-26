# Osuwon Weather Record

Gives the high temperature actually recorded near a place on a past day, anywhere in the world, naming the station, its distance and the source.

- **Intent:** `WEATHER_FORECAST_VERIFY_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-weather.ace-won.workers.dev/weather`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/weather/

## Try it

```bash
curl -s "https://osuwon-weather.ace-won.workers.dev/weather?location=Lagos&date=2026-11-01"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "The recorded high for Lagos, Nigeria on 2026-11-01 was 33 °C, at Lagos (DNMM), 15.8 km away, from 20 airport weather reports archived by Iowa State University's Iowa Environmental Mesonet.",
  "location": "Lagos, Nigeria",
  "date": "2026-11-01",
  "temp_max_c": 33,
  "temp_min_c": 26,
  "precipitation_mm": null,
  "condition": null,
  "station_id": "DNMM",
  "station_name": "Lagos",
  "station_distance_km": 15.8,
  "station_source_flag": "METAR",
  "station_source": "Airport weather reports, Iowa Environmental Mesonet",
  "place": {
    "latitude": 6.4551,
    "longitude": 3.3942
  }
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-weather.ace-won.workers.dev/weather?location=London&date=2027-06-01"
```

Answers `HTTP 200` with `temp_max_c: null` and why: the day is not over, the place is not found, no station within 80 km has a usable record, or a weather archive did not answer.

## What it adds to the Intent

Other miners on this Intent return measured station values too, and some use reanalysis (a model's reconstruction). This one gives one station's recorded high with its name, distance and source, and no figure where there is none. We did not call the others.

## Sources and licences

- [NOAA GHCN-Daily](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily) through NCEI's access services, CC0 1.0
- Airport weather reports (METAR) and the station list from the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) of Iowa State University, [public domain](https://mesonet.agron.iastate.edu/disclaimer.php)
- [Photon](https://photon.komoot.io/) place search over OpenStreetMap data, ODbL 1.0, © OpenStreetMap contributors

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- One station's value, which can differ from the exact spot.
- An airport figure is the highest report of the day: a peak between two reports can be a little higher.
- Where airport reports are thin, as at Lagos on some days, there is no figure.
- Days are the station's local days.
- Coverage of 40 cities at four ages: 157 of 160 ([table](../../evidence/b3/weather-coverage.md)).

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-weather/test/*.test.ts
```

12 of 12 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first worldwide run 16 of 20 (one fault of the miner's in reading the place, one unexplained difference at Seattle, and two where the check compared a different airport); the same cases after the fixes 18 of 20; new cases 8 of 12, then 10 of 12 after NOAA's faulty summary was dropped. 81 of 83 figures compared with NOAA's hourly reports are within 0.6 °C, all 83 within 1.5 °C. Earlier sets, before the second source: 20 of 20, 10 of 10 and 10 of 10. Results: [evidence/b2](../../evidence/b2/)
- [Cases](../../tools/unseen-e/) and [the scorer](../../tools/unseen-e/run.mjs)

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
