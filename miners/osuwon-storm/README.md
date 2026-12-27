# Osuwon Storm

Gives a storm risk from 0 to 1 for a place over the next 1 to 240 hours, and says which part of the forecast or which official alert set it.

- **Intent:** `STORM_ALERT_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-storm.ace-won.workers.dev/storm`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/storm/

## Try it

```bash
curl -s "https://osuwon-storm.ace-won.workers.dev/storm?location=Houston"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "No storm is expected in Houston, Texas, United States over the next 24 hours: risk 0.1359 of 1 (LOW), set by the forecast wind, with sustained wind up to 21.2 km/h, no gust forecast for this area, 0.2 mm of precipitation, no official storm alert.",
  "location": "Houston, Texas, United States",
  "risk_score": 0.1359,
  "risk_level": "LOW",
  "peak_gust_kmh": null,
  "precipitation_mm": 0.2,
  "window": "the next 24 hours, 2026-12-26 05:00 to 2026-12-27 05:00 UTC"
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-storm.ace-won.workers.dev/storm?location=Argentina"
```

Answers `HTTP 200` with a `null` score and the reason: no single point stands for a whole country.

## What it adds to the Intent

Several miners here score storms, some from MET Norway with US warnings. This one publishes its whole scoring rule, shows each part of the score and leaves the gust `null` where its source has none. It is alternative supply.

## Sources and licences

- MET Norway, Locationforecast 2.0: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), also [NLOD 2.0](https://data.norge.no/nlod/en/2.0/); data from MET Norway, The Norwegian Meteorological Institute
- US National Weather Service active alerts: US government open data
- Photon place search: OpenStreetMap data, ODbL 1.0, © OpenStreetMap contributors

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Our scoring rule over public forecasts, not an official warning.
- Gusts and thunder probability come from MET Norway in the Nordic region only; elsewhere they are `null`.
- Official alerts are read inside the United States only.
- A country or region is not scored: name a town or city.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-storm/test/*.test.ts
```

6 of 6 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first score 20 of 20 (st01–st20), then 12 of 12 on new cases after a place-search fix. Results: [evidence/b1](../../evidence/b1/)
- [Cases](../../tools/unseen-d/storm.json) and [the scorer](../../tools/unseen-d/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-storm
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
