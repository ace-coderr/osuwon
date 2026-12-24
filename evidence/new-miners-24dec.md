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

## Citation, second round (same day, before registration)

OpenAlex was removed (it refused the keyless requests); arXiv, DataCite and the doi.org resolver were added. Twenty new cases were committed before the code was changed (`tools/unseen-c/citation-2.json`), ten of them well-known papers with their DOI or arXiv id.

- First score: **18 of 20**, unchanged (`unseen-c/citation-2-first.json`). Misses: a 2024 namesake with citations outranked a 2013 arXiv original, which carries none; a published version was left out because Crossref was not waited for.
- After the fix: 20 of 20 (`unseen-c/citation-2-after-fixes.json`). Not a fresh test, and the same questions had just been asked, so answers came from cache: it says nothing about speed, and the second miss passed only because Crossref's answer was cached by then.
- Speed on ten questions never asked before: lookups 0.9 to 1.7 s, well-known papers by title 3.2 to 3.7 s (one 6.9 s), topic searches 4.6 to 7.9 s. Under 3 seconds is not reached for new searches.
- Processor time on those: 5 to 22 ms, over the free plan's 10 ms on most; all succeeded.

## Registry, names without their legal form (same day, code only)

"Apple" listed "APPLE 12" and "APPLE INN" first. A bare name is now also asked for with each legal form; those records are listed first, none is chosen, and several make the answer `ambiguous`. A record literally named "Siemens" no longer stands alone beside Siemens Aktiengesellschaft. The twenty committed cases still pass (20 of 20); they were not new to this change. `miner.yaml` is unchanged.
