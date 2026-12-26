# Osuwon Filings

Counts and lists what a listed company has filed with the US Securities and Exchange Commission in a period.

- **Intent:** `REGULATORY_FILING_MONITOR_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-filings.ace-won.workers.dev/filings`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/filings/

## Try it

```bash
curl -s "https://osuwon-filings.ace-won.workers.dev/filings?entity=Apple&period=2025"
```

The live miner has its contact address set. A copy you run yourself answers `HTTP 503`, `unavailable`, until you set one, from this folder: `npx wrangler secret put SEC_CONTACT` and type an email address. It is sent only to SEC, as its fair access rules require.

## What it adds to the Intent

Several miners here count SEC filings. This one counts every form in the period, insiders' forms included, and says so in the answer. It is alternative supply.

## Sources and licences

- SEC EDGAR: company list and submissions records, US government data

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- US filings only.
- Every form is counted, including insiders' Forms 3, 4, 5 and 144 and amendments.
- Listed companies only, by name or ticker.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-filings/test/*.test.ts
```

6 of 6 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: **0 of 20** on the first run, as SEC refused the request header as first written. After the fix: 19 of 20 on the same cases, then 12 of 14 and 9 of 10 on new ones (14 of 14 on the second set after its fix). Expected counts were taken from EDGAR's own company search.
- [How it was tested](../../evidence/b1.md)
- [Cases](../../tools/unseen-d/filings.json) and [the scorer](../../tools/unseen-d/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-filings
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
