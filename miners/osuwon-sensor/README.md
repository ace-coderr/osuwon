# Osuwon Sensor

Gives the latest published reading of a public weather station, buoy or river gauge, with its unit and time.

- **Intent:** `SENSOR_TELEMETRY_VERIFY_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-sensor.ace-won.workers.dev/sensor`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/sensor/

## Try it

```bash
curl -s "https://osuwon-sensor.ace-won.workers.dev/sensor?sensor=KJFK&metric=temperature"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "The temperature at New York, Kennedy International Airport was 6 degC at 2026-12-26T16:35:00Z (23 minutes ago).",
  "sensor": "KJFK",
  "metric": "temperature",
  "value": 6,
  "unit": "degC",
  "observed_at": "2026-12-26T16:35:00Z",
  "station_name": "New York, Kennedy International Airport",
  "age_minutes": 23
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-sensor.ace-won.workers.dev/sensor?sensor=41001&metric=wave%20height"
```

Answers `HTTP 200` with `value: null` and why: no such station, a measurement it does not take, or a last reading older than 48 hours.

## What it adds to the Intent

Other miners on this Intent read public station feeds too. This one takes a station id from any of three public networks and refuses to call an old reading current. We did not call the others.

## Sources and licences

- US National Weather Service observations (`api.weather.gov`), public domain
- [NOAA National Data Buoy Center](https://www.ndbc.noaa.gov/), public domain
- [U.S. Geological Survey](https://waterdata.usgs.gov/) water data, public domain

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Not yet quality controlled by the source.
- Older than 48 hours is not given as current.
- Three US networks; no private or home sensors.
- No second source is compared: the station is the record.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-sensor/test/*.test.ts
```

6 of 6 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 15 of 20; the same cases run again 17 of 20; after a further fix 19 of 20; new cases 11 of 11. Results: [evidence/b2](../../evidence/b2/)
- [Cases](../../tools/unseen-e/sensor.json) and [the scorer](../../tools/unseen-e/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-sensor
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
