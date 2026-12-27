# Osuwon Almanac

Gives the air temperature now for a city or a pair of coordinates, with the hour it is for.

- **Intent:** `WEATHER_CHECK_TEMPERATURE`
- **Telegraph registration:** 7089, live, approved 24 December after passing 3 of 3 graded questions (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/7089))
- **Live endpoint:** `https://osuwon-almanac.ace-won.workers.dev/almanac`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/almanac/

## Try it

```bash
curl -s "https://osuwon-almanac.ace-won.workers.dev/almanac?location=London"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "temperature_c": 12.1,
  "time": "2026-12-26T04:00:00Z",
  "value_kind": "forecast model",
  "reason": "12.1 °C (53.8 °F) in London, England, United Kingdom for 04:00 UTC, from MET Norway's forecast model, not a station reading. Other places of that name include London, Ontario, Canada; London, Kentucky, United States; London, Ohio, United States."
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-almanac.ace-won.workers.dev/almanac?location=France"
```

Answers `HTTP 200` with `found: false` and the reason: “France is a country, which has no single temperature. Name a town or city in it.”

## What it adds to the Intent

Several miners here also read MET Norway. This one says the figure is modelled and not a station reading, names which place of a shared name it took, and refuses a whole country instead of picking a village. It is alternative supply.

## Sources and licences

- MET Norway, Locationforecast 2.0: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), also [NLOD 2.0](https://data.norge.no/nlod/en/2.0/); data from MET Norway, The Norwegian Meteorological Institute
- Photon place search: OpenStreetMap data, ODbL 1.0, © OpenStreetMap contributors

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- A forecast model’s value, not a weather station reading.
- Where several places share a name, the best known is used and the others are listed.
- A country or state is not answered: name a city.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-almanac/test/*.test.ts
```

6 of 6 tests passed on 26 December 2026. They run without any account or network key.

- [new-miners-24dec.md](../../evidence/new-miners-24dec.md): cases committed first, first scores and fixes
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-almanac
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner. `index.ts` takes the request; the work is in `logic.ts`
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file registered with Telegraph. The node holds its hash, so it is not edited
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all thirteen

All thirteen miners: [the repository](../../README.md).
