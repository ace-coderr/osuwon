# Osuwon Unemployment

Gives a country's unemployment rate for a year, or the latest year, and says which year it used.

- **Intent:** `MACRO_ECONOMIC_INDICATOR_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-unemployment.ace-won.workers.dev/unemployment`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/unemployment/

## Try it

```bash
curl -s "https://osuwon-unemployment.ace-won.workers.dev/unemployment?indicator=unemployment%20rate&country=Nigeria&year=2030"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "Nigeria's unemployment rate was 3.064% of the labour force in 2025; there is no figure for 2030, so 2025 is used (World Bank, modelled ILO estimate).",
  "rate_pct": 3.064,
  "year_used": 2025,
  "year_asked": 2030,
  "country": "Nigeria",
  "iso3": "NGA"
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-unemployment.ace-won.workers.dev/unemployment?indicator=inflation&country=Ghana"
```

Answers `HTTP 400`: only the unemployment rate is given.

## What it adds to the Intent

Many miners here read the same World Bank series. This one covers unemployment only, takes everyday country names and questions, and answers from a dated copy, saying so, when the Bank's API does not. It is alternative supply.

## Sources and licences

- The World Bank: World Development Indicators: ILO Modelled Estimates database (ILOEST), series SL.UEM.TOTL.ZS, CC BY 4.0

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- One indicator.
- Modelled ILO estimates, which can differ from a country's own published rate.
- `rate_pct` is `null` where the Bank has no figure at or before the year.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-unemployment/test/*.test.ts
```

5 of 5 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first score 18 of 20 (un01–un20), 11 of 12 on new cases, then 8 of 8 on a third set. Results: [evidence/b1](../../evidence/b1/)
- [Cases](../../tools/unseen-d/unemployment.json) and [the scorer](../../tools/unseen-d/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-unemployment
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
