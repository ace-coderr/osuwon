# Osuwon Travel

Says whether US airports are disrupted now, from the FAA's status feed: ground stops, ground delay programs, delays and closures.

- **Intent:** `TRAVEL_DISRUPTION_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-travel.ace-won.workers.dev/travel`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/travel/

## Try it

```bash
curl -s "https://osuwon-travel.ace-won.workers.dev/travel?route_or_flight=SFO"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "Yes, disrupted. San Francisco Intl (SFO): a ground delay program averaging 1 h 29 min, at most 6 h 56 min (other). FAA status as of 20:10 UTC on 2026-12-26.",
  "route_or_flight": "SFO",
  "disrupted": true,
  "status": "ground delay program",
  "delay_minutes": 89,
  "reason": "SFO: other",
  "flight": null,
  "airports": [
    {
      "code": "SFO",
      "name": "San Francisco Intl",
      "disrupted": true,
      "status": "ground delay program",
      "ground_delay": {
        "reason": "other",
        "average_minutes": 89,
        "max_minutes": 416
      }
    }
  ],
  "checked_at": "2026-12-26T20:10:25Z",
  "covers": "airports of the United States and its territories in the FAA's National Airspace System, and any foreign airport the FAA lists in a program"
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-travel.ace-won.workers.dev/travel?route_or_flight=Heathrow"
```

Answers `HTTP 200` with `disrupted: null` and why: a place outside the FAA's coverage, another day, or a flight number with no disrupted airport named.

## What it adds to the Intent

Other miners on this Intent read the FAA's feed too, some alongside weather or aircraft positions. This one tells a closure to private aircraft apart from a closed airport, gives no verdict on a single flight, and takes city names and routes. We did not call the others.

## Sources and licences

- [FAA National Airspace System status](https://nasstatus.faa.gov/), a work of the United States government
- Airport names from the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) station list, public domain

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- United States only.
- Airport-level: the FAA publishes nothing about single flights or routes.
- Current status only: no forecast, no history.
- No delay listed does not mean every flight is on time.
- If the FAA's feed does not answer, a copy up to ten minutes old may be given, with its update time.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-travel/test/*.test.ts
```

3 of 3 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 4 of 20 (the miner's calls to the FAA's feed were failing); the same cases after retries and caching 20 of 20; new cases 12 of 12. The check reads the FAA's feed itself when it scores: there is no second publisher of the FAA's programs to compare with. Results: [evidence/b3](../../evidence/b3.md)
- [Cases](../../tools/unseen-f/) and [the scorer](../../tools/unseen-f/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-travel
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
