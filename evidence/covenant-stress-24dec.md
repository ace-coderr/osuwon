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

## The last round: the model also pairs reports with duties

Later the same day. Two live answers were wrong or unread: a company called "Finch Tuning" lost the word "Tuning" from its
name because tuning was also the duty, and "will be paid ... by Alder Schools" made the wrong side the payer, after which
the answer said the text reported no performance. Both are fixed, and both now answer as expected with the real model.

The change: the model call that already judges risk also returns, for each report, the exact words of the report and of the
duty. The rules check the quotations and do all dates and statuses. Where rules and model differ, the duty is left open.

All runs in this section use the real model on the same date, live code against new
(`run.mjs <set> --model <pass-through> --cache <file>`). Both sets were committed with their answers before being run.

| Set | Version | Right | Unclear | WRONG |
|---|---|---|---|---|
| first new thirty (`unseen30.mjs`) | live code | 6 | 22 | 2 |
| | new code, first run | 20 | 7 | 3 |
| | new code after fixes made from that run (tuned) | 27 | 2 | 1 |
| **last thirty (`unseen30b.mjs`), no change after it was run** | live code | 7 | 19 | 4 |
| | **new code** | **19** | **7** | **4** |

**On text it has not seen, expect about 1 answer in 8 to state something wrong and 1 in 4 to leave something open.** The
model pairing mostly turns "unclear" into "right"; it did not make wrong answers rarer. On the first new thirty its first run
was wrong once more than the live code, and that run was not deployed.

After the last thirty had run, two regressions seen on the older sets were fixed (a noon deadline met the day before, and
writing a draft counted as receiving it). The last thirty scored the same before and after. The older sets, by rule only,
are now no worse than the live code on any count: 53 / 7 / 0, 27 / 3 / 0 and 26 / 3 / 1.

- Risk: on eight contracts that carry both a report and one risk or none, live and new both gave 8 of 8 the expected level
  (`tools/covenant-stress/risk-pairs.mjs`).
- AI cost per answer, counted from the model's own usage: about 15 to 16 neurons before, 23 to 24 after, on contracts that
  report events (up about 8). A contract with no report sends the same question as before.
- The first deploy (version `79fc855b`) failed one of the six live model checks: the model tied "a colleague of the warden
  cleared some litter" to the other side's duty, neither duty had a named party to compare with, and the answer said
  `Compliant`. A stranger's act can no longer settle such a duty. Every set above scored the same after that fix.
- 290 unit tests pass. Deployed as version `5ead0da0`; `miner.yaml` unchanged.
