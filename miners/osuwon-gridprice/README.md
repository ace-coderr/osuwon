# Osuwon Grid Price

Gives CAISO's day-ahead locational marginal price for a node or hub and an hour, in US dollars per MWh, with its parts.

- **Intent:** `GRID_POWER_PRICE_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-gridprice.ace-won.workers.dev/gridprice`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/gridprice/

## Try it

```bash
curl -s "https://osuwon-gridprice.ace-won.workers.dev/gridprice?node_or_zone=NP15&interval_start=2026-12-20T18:00:00Z"
```

The answer it gives, trimmed (figures read on 26 December 2026):

```json
{
  "answer": "The CAISO day-ahead price at TH_NP15_GEN-APND (NP15 trading hub, Northern California) for the hour starting 2026-12-20 18:00 UTC (2026-12-20 10:00 Pacific) was $41.55 per MWh: energy $27.11, congestion $13.89, losses $0.54. Source: California ISO.",
  "lmp_usd_per_mwh": 41.54536,
  "node_or_zone": "TH_NP15_GEN-APND",
  "area": "NP15 trading hub, Northern California",
  "market": "day-ahead",
  "interval_start": "2026-12-20T18:00:00Z",
  "interval_end": "2026-12-20T19:00:00Z",
  "local_time": "2026-12-20 10:00 America/Los_Angeles",
  "hours": 1,
  "currency": "USD",
  "energy_usd_per_mwh": 27.1135,
  "congestion_usd_per_mwh": 13.8923,
  "loss_usd_per_mwh": 0.53956,
  "ghg_usd_per_mwh": 0
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-gridprice.ace-won.workers.dev/gridprice?node_or_zone=ERCOT%20Houston%20hub&interval_start=2026-12-20T18:00:00Z"
```

Answers `HTTP 200` with `lmp_usd_per_mwh: null` and why: another operator, no node named, a day not yet published, or no data for that node and hour.

## What it adds to the Intent

Other miners on this Intent read CAISO's day-ahead price too. This one knows the hubs and utility areas by name, reads times in the forms people write them and says what it assumed, gives the price's parts, and says which hub it used when only California was named. We did not call the others.

## Sources and licences

- [CAISO OASIS](https://oasis.caiso.com/), `PRC_LMP` day-ahead, under CAISO's [terms of use and API terms](https://www.caiso.com/privacy-terms-of-use); California ISO credited

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Day-ahead only: no real-time or five-minute prices.
- CAISO's nodes only: not ERCOT, PJM or Europe.
- A day's prices appear around 1 pm Pacific the day before; CAISO keeps about three years.
- A whole day's figure is a simple average, not load-weighted.
- When many ask at once, CAISO may ask us to wait and the answer is an error to retry.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-gridprice/test/*.test.ts
```

4 of 4 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 20 of 20; new cases 12 of 12. The check fetches CAISO's file itself and reads it apart from the miner: there is no second publisher of these prices to compare with. Results: [evidence/b3](../../evidence/b3.md)
- [Cases](../../tools/unseen-f/) and [the scorer](../../tools/unseen-f/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-gridprice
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
