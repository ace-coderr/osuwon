# Processing time per request (2026-12-20)

> The test cases and contracts behind these results were drafted with AI (note added 2026-12-22).

Target: under Cloudflare's free limit of 10 ms CPU per request, worst cases included.

**Result: met for contract audit, classification and extraction (p95 4 to 8 ms; one request at 12 ms). Not met for
CVE lookups that are not yet cached (p95 15 ms, max 16 ms). Cached CVE lookups take 1 to 4 ms.**

## Method
CPU time as Cloudflare reports it (`cpuTime` from `wrangler tail`) on the live Workers, 30 requests per miner.
Script: `tools/cpu/measure.mjs`. For the three model miners the last requests are the largest input allowed. The CVE
run is 15 identifiers not asked before in the run, then the same 15 again from the cache.

## Final build

| Miner | Requests | p50 | p95 | max | Largest inputs | HTTP |
|---|---|---|---|---|---|---|
| osuwon-covenant | 30 | 1 | 8 | 9 | 8, 8, 9, 6 | 30 x 200 |
| osuwon-extract | 30 | 2 | 8 | 12 | 7, 8 | 30 x 200 |
| osuwon-classify | 30 | 3 | 4 | 7 | 3, 3 | 30 x 200 |
| osuwon-cve | 30 (29 traced) | 3 | 15 | 16 | | 30 x 200 |

Times are in ms. The covenant large inputs are: one sentence repeated, 70 different two-duty clauses, and long prose.
Each miner's highest times include the first request a fresh instance served.

Times in request order:

- covenant: 2 1 1 1 1 2 1 2 1 1 1 1 1 1 1 1 1 1 2 2 2 1 1 1 1 1 8 8 9 6
- extract: 12 2 4 2 4 3 2 2 2 2 3 2 2 2 2 2 3 4 4 2 2 2 4 1 2 1 2 2 7 8
- classify: 7 3 3 4 4 2 4 3 3 3 3 2 2 2 2 2 3 2 2 2 3 2 3 4 3 2 2 2 3 3
- cve: 16 3 5 3 4 15 11 15 3 7 3 6 3 4 3 (first asks), 2 2 2 2 2 2 2 2 1 1 2 2 3 4 (cached)

## Extraction from a link (5 large Wikipedia articles)

| Build | p50 | p95 | max |
|---|---|---|---|
| Reading the HTML page, 150 kB cap | 9 | 18 | 18 |
| Reading the HTML page, 120 kB cap | 12 | 24 | 24 |
| Article as plain text from Wikipedia's API (current) | 5 | 5 | 5 |

Links to the other allowed hosts are still read as served (HTML capped at 120 kB). A large HTML page from one of
them can exceed 10 ms; only Wikipedia was measured.

## Worst cases, local (`tools/cpu/bench.mjs`)
Fake model and upstreams, so this times only our code, on a desktop CPU that is faster than a Worker.

| Case | Before | Now (warm) |
|---|---|---|
| contract of money and dates | up to 174 | 4 |
| one very long clause | 99 | 4 |
| extraction, long digit and comma runs | up to 101 | under 6 |
| hostile HTML from a link | 1600 to 5300 | under 5 |
| largest contract, many clauses | | 6 (27 on a fresh instance) |

## Earlier live figures
CVE before the answer cache: p95 19, max 23.

## The CVE miner
The answer is assembled from three upstreams and hashed. The NVD records sampled are small (8 to 87 kB), and a trial
build that skipped OSV was no faster, so no further heavy step was found to move out of the request. Answers are
cached for 6 hours, so a repeated identifier costs 1 to 4 ms. Cloudflare allows an occasional overrun and ends
Workers that overrun consistently; the paid plan (30 s limit) would remove the risk.
