# Classify's score: 0 in epoch 249, 0.9944 in epoch 250 (checked 2026-12-22)

## Epoch 250

Read from the node at 14:58 UTC: `osuwon-classify` is ranked 5th with 0.9944; the best score on the Intent is 0.9973. It was scored at 14:34 UTC.

Between the two scorings the label-list change below was deployed (about 13:33 UTC), and our log shows the node's calls at 12:46 (two) and
14:15 UTC answered 200. That does not show the change is why the score moved: we never saw what the node sent when it was refused. The test is
still recorded as inconclusive, with no graded question. One epoch is not a track record.

## Epoch 249, the score of 0

**The cause is not established.** What is known:

- Epoch 249 ranks `osuwon-classify` (6717) 16th with a score of 0. The top four score 0.996 to 0.997.
- Our call log shows one call from the node's address before that scoring, at 11:40:52 UTC, answered **400**. Request bodies are not kept, so what
  it sent is not known. Scoring ran at 12:05:18.
- The node's validation record says `inconclusive`, `asked: 0`, "could not be validated on our side within 24h0m0s (last cause: adapter)".

Since 2026-12-22 the code and reason of every 4xx classify gives are written to the call log (never the request), so the next refusal will say why.

## Missing `categories` was the first guess, and it does not hold for calls through Telegraph

The Intent marks both `text` and `categories` as required. Four calls through Telegraph with only a question, two of them naming the labels in the
question, were refused by Telegraph itself (`categories is required (string)`) before any miner was called. The evaluator may build its requests
another way, so this does not rule it out.

## Answers compared with the top two miners

Same text and labels. The other two were called through Telegraph, ours directly.

| Input (shortened) | a1-preflight | sentinel-risk-oracle | osuwon-classify |
|---|---|---|---|
| Charged twice for a subscription | billing, 0.7 | billing, 0.99 | billing, 0.95 |
| A late goal sends a club to the cup final | sports, 0.7 | sports, 0.99 | sports, 0.95 |
| Clean room, rude staff, will not return | negative, 0.7 | negative, 0.99 | negative, 0.85 |
| Parcel marked delivered but missing | shipping problem, 0.7 | shipping problem, 0.25 | shipping problem, 0.95 |

All three return `category`, `reason` and `confidence`, and agree on every label. Nothing here explains a score of 0.

## What was changed

A label list the Intent allows could still get a 400 from us: one label alone, a list separated by `/` or "vs", or labels over 80 characters (they
were dropped). All are now answered; a single label is weighed against "other" and the reason says so. Deployed as version
`ac0692b0-ead1-4677-a556-97ca3dd09f42` and checked directly. A request with no `categories` is still refused, as the Intent requires it.

## The other miners' inputs

Read from the node on 2026-12-22 at 13:36 UTC: no Intent we mine has an optional input. `CVE_LOOKUP_CVSS` now lists no inputs at all (CVE is parked).
`CONTRACT_OBLIGATION_AUDIT_GENERAL` requires `contract`; covenant still refuses a text of fewer than four words.
