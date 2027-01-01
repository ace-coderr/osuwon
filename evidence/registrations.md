# Registration status, read from the devnode (2026-12-21 08:25 UTC)

Source: `GET https://devnode.telegraphprotocol.com/api/miners/<id>/validation`. The paths `/api/registrations/by-id/<id>` and
`/api/explorer/miners/<id>/validation` named in the task return 404 on the devnode (the explorer host redirects to a web page, the api host answers 502),
so this endpoint, which the earlier checks used, is the one read. It has no `rejection_reason`, `updated_at` or queue-position field; it has `activation_status`,
a per-intent `state`, `reason` and `decided_at`.

| Registration | Miner | activation_status | Intent state | Reason (as returned) | decided_at |
|---|---|---|---|---|---|
| 6665 | osuwon-cve | **rejected** | rejected, routable false, attempts 1 | answered 2 of 2; 1 of 2 graded answers matched the reference within tolerance; needs 2 | 2026-12-21T07:12:19Z |
| 6716 | osuwon-extract | **active (LIVE)** | approved, routable true, attempts 1 | passed 4 of 5 graded questions; needed 3 | 2026-12-21T07:11:26Z |

Raw responses: `evidence/registration-6665.json`, `evidence/registration-6716.json`.

## 24 December 2026: five later registrations, read about 17:00 UTC

Same endpoint. A rank is not given here: it changes every epoch.

| Registration | Miner | activation_status | Intent state | Reason (as returned) | decided_at |
|---|---|---|---|---|---|
| 7039 | osuwon-footing | **active (LIVE)** | inconclusive, routable true, attempts 1 | made routable without a graded question (grade_error) | 2026-12-24T02:22:45Z |
| 7088 | osuwon-registry | pending | queued (position 58), routable false | none yet | none yet |
| 7089 | osuwon-almanac | **active (LIVE)** | approved, routable true, attempts 1 | passed 3 of 3 graded questions; needed 2 | 2026-12-24T11:46:17Z |
| 7090 | osuwon-mailguard | pending | queued (position 62), routable false | none yet | none yet |
| 7118 | osuwon-citation | pending | queued (position 96), routable false | none yet | none yet |

The `miner.yaml` hash the node holds for each matches the file in this repository.

## 26 December 2026: the two miners that had been resubmitted

Read about 03:00 UTC from `GET https://devnode.telegraphprotocol.com/api/miners/<id>`.

| Registration | Miner | activation_status | Intent state | Node's test | decided_at |
|---|---|---|---|---|---|
| 6665 | osuwon-cve | **active (LIVE)** | approved, routable true, basis graded | passed 1 of 1 | 2026-12-25T17:12:42Z |
| 7090 | osuwon-mailguard | pending | queued, routable false | none yet | none yet |

All other registrations read the same day were active.

## 26 December 2026, later: Mailguard accepted without a graded question

Read from `GET https://devnode.telegraphprotocol.com/api/miners/7090/validation`.

| Registration | Miner | activation_status | Intent state | Reason (as returned) | decided_at |
|---|---|---|---|---|---|
| 7090 | osuwon-mailguard | **active (LIVE)** | inconclusive, routable true, asked 0 | could not be validated on our side within 24h0m0s (last cause: adapter) | 2026-12-26T09:23:49Z |

"Our side" is the node's: no question was graded, so this acceptance says nothing about the miner's answers.

## 27 December 2026: Sensor accepted without a graded question

Read from `GET https://devnode.telegraphprotocol.com/api/miners/7290/validation`.

| Miner id | Slug | Node status | Validation | Reason | Decided (UTC) |
|---|---|---|---|---|---|
| 7290 | osuwon-sensor | **active (LIVE)** | inconclusive, routable true, asked 0 | could not be validated on our side within 24h0m0s (last cause: ours) | 2026-12-27T17:46:48Z |

"Our side" and "ours" are the node's words, about itself. No test answer was scored.

## 27 December 2026, later: SLA and six more accepted without a graded question

Read from `GET https://devnode.telegraphprotocol.com/api/miners/7292/validation`, `…/7276/validation` and `…/7275/validation`.

| Miner id | Slug | Node status | Validation | Reason | Decided (UTC) |
|---|---|---|---|---|---|
| 7292 | osuwon-sla | **active (LIVE)** | inconclusive, routable true, asked 0 | could not be validated on our side within 24h0m0s (last cause: grade_error) | 2026-12-27T18:20:51Z |
| 7276 | osuwon-filings | **active (LIVE)** | inconclusive, routable true, asked 0 | could not be validated on our side within 24h0m0s (last cause: adapter) | 2026-12-27T18:30:24Z |
| 7275 | osuwon-unemployment | **active (LIVE)** | inconclusive, routable true, asked 0 | could not be validated on our side within 24h0m0s (last cause: adapter) | 2026-12-27T18:35:22Z |
| 7291 | osuwon-tx | **active (LIVE)** | inconclusive, routable true, asked 0 | could not be validated on our side within 24h0m0s (last cause: adapter) | 2026-12-27T18:42:54Z |
| 7278 | osuwon-forecast | **active (LIVE)** | inconclusive, routable true, asked 0 | could not be validated on our side within 24h0m0s (last cause: adapter) | 2026-12-27T18:43:55Z |
| 7280 | osuwon-gas | **active (LIVE)** | inconclusive, routable true, asked 0 | could not be validated on our side within 24h0m0s (last cause: adapter) | 2026-12-27T18:46:57Z |
| 7274 | osuwon-screening | **active (LIVE)** | inconclusive, routable true, asked 0 | could not be validated on our side within 24h0m0s (last cause: adapter) | 2026-12-27T18:49:27Z |

## 1 January 2027: Lookalike and Payee

Read from `GET https://devnode.telegraphprotocol.com/api/miners/<id>/validation` at 21:54 UTC.

| Registration | Miner | activation_status | Intent state | Registered, as the node has it |
|---|---|---|---|---|
| 7992 | osuwon-lookalike | **active (LIVE)** | not_queued, routable true | 2027-01-01T21:47:39Z |
| 7993 | osuwon-payee | **active (LIVE)** | not_queued, routable true | 2027-01-01T21:53:39Z |

The node answered both with `"mode": "off"` and `"mode_reason": "migration 0051 not applied"`. No graded question had been asked or queued, so being active says nothing about the answers. [Checks](new-intents.md).
