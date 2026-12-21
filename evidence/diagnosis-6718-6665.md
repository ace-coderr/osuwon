# Diagnosis of the two rejections (2026-12-21 12:20 UTC). Nothing resubmitted, nothing redeployed.

Spend: 2 paid asks, $0.02 of the $0.20 cap (escrow spendable $0.19 after).

## What could not be done as asked
`telegraph_ask_miner` cannot reach our rejected miners: slug `osuwon-covenant`, id `6718`, slug `osuwon-cve` all return `404 miner_not_found`
(a rejected, non-routable registration is not addressable through the node). So the node's own `field_status` (ok / rejected / missing) for our
answers could not be read. What follows applies our YAML `intent_mapping` by hand to answers from our Workers and to stored node-check answers.
Our covenant Worker also refused fresh calls from this machine today (`daily_budget_reached`, resets 00:00 UTC), so its answers below come from the
stored 2026-12-21 node-check run (`tools/node-check/dec21-results/osuwon-covenant.json`) and from our by-rule reader run over the 20 pool prompts.

## 1. COVENANT #6718: rejected 07:26:38 UTC, "0 of 4 graded answers scored at least halfway from the known-bad to the known-good answer; needs 3"

### (a) Field marks after our mapping
Our mapping reads `result.verdict`, `result.obligations`, `result.clauses`, `result.summary`. Every one is present in every stored answer, the verdict is always one of the
four allowed values (Compliant, Partially compliant, Non-compliant, Unclear), and the three other fields are non-empty. So by the node's own rule seen on the rank-1 miner
(`field_status`: enum value in the allowed set = ok, empty = missing) all four would be `ok`. The rejection is therefore not a parse failure: it is the judge scoring the content.

### (b) Best approved miner, `contract-obligation-auditor` (#6534, rank 1), same contracts, node-parsed
Contract B (150 of 200 units delivered, no payment) came back with `field_status` all `ok`:
- verdict `Non-compliant`
- obligations: `["Seller must deliver 200 units by 1 November 2026", "Buyer must pay within 30 days of delivery"]` (plain sentences)
- clauses: the two clauses quoted verbatim, nothing added
- summary: one prose sentence, "The Seller failed to meet the delivery deadline of 1 November 2026, resulting in a non-compliant status."
Contract A (an ordinary delivery, payment and no-subcontracting clause) came back with "No contract text was provided" (verdict rejected, two fields missing): that miner failed on A, and it still holds rank 1.

Ours, from the stored run, for "Is anything late?":
- obligations: `"Kano Print: supply 500 banners; due 2026-11-03; OVERDUE; clause 1"` (semicolon records, ISO dates, capitals, clause number)
- clauses: `"clause 1 (characters 0-58): \"1. Kano Print shall supply 500 banners by 3 November 2026.\""` (location prefix, then the quote)
- summary: `"Non-compliant as of 2026-12-21: 2 obligations (1 overdue, 1 not yet due). Overdue: clause 1, supply 500 banners, due 2026-11-03. Not found: governing law, termination, limitation of liability and 5 more."`

### (c) Scoring config and the 20 pool rows as reference
The intent is `judgment` ("a trained model scores the answers"; `via: generic`, no bootstrap evaluator, no adapter detail published). Only `verdict` is a processed enum;
`obligations`, `clauses` and `summary` are `off_chain` free text. The model compares the answer with a known-good and a known-bad answer. The known-good answers in our own pool
rows (`chosen`) are one or two plain sentences that restate the facts and say whether the risk is low, high or unlimited, for example "Client owes two payments: first instalment USD 7,000 within 10 days of signature; second instalment USD 5,000 within 10 days of delivery of the final report (total fee USD 12,000). Risk is low, though the second deadline is tied to delivery."

Our by-rule reader run over those 20 prompts (script in the scratchpad, logic imported from `miners/osuwon-covenant/src/logic.ts`):
| Measure | Result |
|---|---|
| Figures in the 20 known-good answers (amounts, day counts) | 30 |
| Found in our `summary` | **2 of 30** |
| Found anywhere in our answer (obligations or clauses) | 19 of 30 |
| Known-good answers that comment on risk | 8 of 20 |
| Our `summary` that mentions risk | **0** |

So the facts are in our answer but not in the one free-text field written as a summary; the summary is a count ("1 obligation (1 open)") plus "Not found: governing law, termination, limitation of liability and 5 more", which
is boilerplate on every answer. Three defects showed up in the same run:
1. A comma inside an amount is read as the end of the timing: the obligation for "USD 7,000 within 10 days of signature and USD 5,000 within 10 days of delivery" gets `timing: within 10 days of signature and USD 5`.
2. The question sentence in front of the clause ("Which obligations does this clause create, for whom, and by when? Flag the risks.") is read as clause 1, so every location and clause number is shifted.
3. "Nothing in this Agreement limits that indemnity" is not flagged as unlimited liability: the risk pattern only knows "unlimited" and "without limit".
I have not seen the judge, so the link between these and the 0 of 4 is a strong inference, not a proof.

### (d) Proposed fix (response shape in the Worker; no YAML change)
1. `summary`: one or two plain sentences naming who owes what, the amount and the deadline for up to three obligations, the status in words, then one risk sentence (low, or what is unlimited or one-sided). Take the "Not found: ..." text out of it; it stays in `missing_clauses`.
2. `obligations`: plain sentences ("The Client must pay USD 7,000 within 10 days of signature."), status in words after a dash, no capitals, no clause numbers.
3. `clauses`: the verbatim quotation only. Move location and risk tags to extra fields (`clause_locations`, `risks`), which the mapping does not read.
4. Fix the three defects above, and add tests with the 20 pool prompts (figures present in the summary, a risk sentence where the known-good has one).
5. The verdict logic stays as it is.
`miner.yaml` does not change: the four mapped paths are the same. **Hash stays `0x37bf54d46d1d413ae51e442e77e5354da3e26c835defa98c580b55ac2e48a1d7`.** The Worker would be redeployed, and the registration resubmitted after that, on your word.

## 2. CVE #6665: rejected 07:12:19 UTC, 1 of 2 matched
- The node cannot be asked about our miner (404, as above). Our own Worker, mapped by our YAML: `CVE-2014-0160` gives `cvss_score` 7.5 (a JSON number), severity HIGH, published 2014-04-07, 8 references, source NVD, CVSS 3.1;
  `CVE-2017-0144` gives 8.8 (number), HIGH, published 2017-03-17, 8 references, NVD, 3.1. The intent's `cvss_score` is a `number` and the only scored field, so these parse as numbers; both agree with the three truth sources.
- Which two CVEs the second attempt asked: not recoverable (see `evidence/cve-6665-attempt2.md`: no answer-cache write between 06:24:50 and 08:30, no call log on osuwon-cve, Workers Logs not readable from here).
- Our three truth sources: `eligible` since 2026-12-21 07:42:26 UTC (epoch 241 rollover), 30 minutes after the 07:12 decision; the active snapshot has 37 sources from 16 submitters.

## 3. Refresh workflow
Run 50798745263 at 12:17 UTC, success in 17 s. `/health` afterwards: threat ipsum, tor, kev `age_hours` 0; url ipsum 0. Fixed questions again: threat 4/4, url 3/3.
