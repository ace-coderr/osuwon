# Covenant: what happened against what is owed, stress test of 24 December 2026

A paid call that day (MCP_EVIDENCE.md, section 14) read a payment made on time as "timing not stated" and dated it wrongly.
The fix is general: a report attaches to a duty only when who did it, what was done and what it was done to all agree; if two
duties could be meant, or dates or amounts conflict, the answer is `timing unclear` and says what is missing.

Who wrote what: the same author wrote the rules and the contracts, drafted with AI. This is a stress test, **not independent
testing**. Each set was committed with its expected answers before it was run. All runs below are by rule only, without the
language model (`node tools/covenant-stress/run.mjs set60.mjs`).

- **right**: every status, date and the verdict as expected.
- **unclear**: nothing false is asserted, but something the text settles is left open.
- **WRONG**: a status, date or verdict is stated that the text does not support.

## First score of each set, as it came

| Set | Contracts | Right | Unclear | WRONG | Code live before 24 Dec, same set (right / unclear / WRONG) |
|---|---|---|---|---|---|
| sixty, after the first fix | 60 | 27 | 19 | 14 | 26 / 11 / 23 (rescored) |
| sixty, rescored: the scorer had matched "clean" to "pay within 10 days of the cleaning" | 60 | 35 | 16 | 9 | |
| fresh thirty, after fixes from the sixty | 30 | 16 | 7 | 7 | 15 / 5 / 10 |
| second thirty, after fixes from the first | 30 | 18 | 5 | 7 | 10 / 6 / 14 |

On each set the new code was wrong less often than the old, and on each unseen set it was still wrong in about one contract
in four or five. One of the seven in the second thirty is a fault in the expected answer, not in the miner. One contract of
that set had its currency changed after the run, because seven of its words matched an older file.

## The same sets after the fixes (tuned on them, so not a measure of unseen text)

| Set | Right | Unclear | WRONG |
|---|---|---|---|
| sixty | 53 | 7 | 0 |
| first thirty | 27 | 3 | 0 |
| second thirty | 25 | 4 | 1 (the expected answer: a duty running to 31 December is "not yet due") |

**The target of zero wrong is met only on text the rules were fixed against.** On wording they have not met, expect errors.

## Other checks

- Risk level, risk list and missing clauses are identical between the old and the new code on 252 earlier and new contracts
  (rule run). The risk code was not changed.
- Real model, six contracts, locally and then live: 6 of 6 as expected (`tools/covenant-stress/model-check.mjs`).
- 287 unit tests pass. Deployed as version `1a882a43`; `miner.yaml` unchanged.
