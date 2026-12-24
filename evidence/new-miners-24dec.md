# Four new miners, 24 December 2026: registry, almanac, citation, mailguard

None is registered. Each has twenty cases with expected answers, committed before any of its code (commit 9d153bc), scored by `tools/unseen-c/run.mjs`
against the deployed worker. The same author wrote the cases and the code, so this is a check of behaviour, not an independent test.

| Miner | First score, unchanged | After fixes |
|---|---|---|
| registry | 18 of 20 | 20 of 20 |
| mailguard | 20 of 20 | 20 of 20 |
| almanac | 20 of 20 | 20 of 20 |
| citation | 16 of 20 | 20 of 20 |

The second column is not a fresh test: the misses had been seen. Full answers are in `evidence/unseen-c/`.

## What the first run missed
- registry, 2: "Germany" was read as DD, the withdrawn code for East Germany, which carries the same name.
- citation, 3: a search for a paper's own title did not return it; Crossref's general search buries it, its title search does not.
- citation, 1: Crossref took longer than the 9 second limit.

## Found by the audit afterwards (ambiguous names, wrong matches, empty results, a source down)
- almanac: "München" would have been a hamlet in Brandenburg, and "France" a hamlet of that name.
- registry: "Nestlé SA" and "BHP Group Ltd" were not found, because GLEIF searches text literally. "Deutsche Bank AG" was a tie between the company
  and its Paris branch, filed under the same name.
- citation: the total reported counted any shared word (millions). A paper with about 1,000 authors used 29 ms of processor time, mostly its reference
  list, which is no longer fetched.
- A source that is down or refusing gives a typed error, never an empty result (unit tests; DNS failure also seen live).

## Processor time, from `wrangler tail`
Registry 3 to 22 ms (22 on a first request), almanac 2 to 11 ms, citation 3 to 22 ms (22 for the paper with about 1,000 authors), mailguard 5 to 13 ms.
The free plan allows 10 ms; all requests tried succeeded. Some first requests and large records go over.

## Seen live, not fixed
- OpenAlex refuses the keyless citation miner from Cloudflare, so it rests on Crossref alone, and says so.
- "Attention is all you need" lists a 2025 re-registration first: Crossref holds no DOI from the original publisher.
