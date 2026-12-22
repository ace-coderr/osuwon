# Can a reviewer calling the AI miners directly be refused? (checked 2026-12-22)

**Yes, two ways.** Calls made through Telegraph are not affected by either.

| | Calls through Telegraph | Direct calls to Extract, Classify, Covenant |
|---|---|---|
| Per-minute limit | none | 20 a minute per address, then 429 `rate_limited` |
| Daily neurons | up to 10,000 | **2,000, shared by every direct caller, our own tests included**, then 429 `daily_budget_reached` until 00:00 UTC |

The Workers know the node by its address. The call log confirms it: our own paid calls through Telegraph on 22 December arrived from that
address (`13.237.89.59`, client `Go-http-client/1.1`). If the node ever calls from another address it falls under the direct limits.

## How far 2,000 neurons goes

From the offline measurement in [neurons-and-backup.md](neurons-and-backup.md), by the reserve the counter takes before a call:

| Miner | Usual request | Dearest measured | Requests in 2,000 (usual / dearest) |
|---|---|---|---|
| Covenant | 0.7 | 2.7 | about 2,800 / 740 |
| Classify | 2.5 | more when the two readings differ and the larger model is asked | about 800 |
| Extract | 12.4 to 20.9 | 48.7 | about 95 to 160 / 41 |

- A reviewer alone, testing by hand, will not get near it.
- One address at 20 a minute with large Extract requests uses the whole share in about two minutes. Anyone can do that, and reviewers
  would then be refused for the rest of the UTC day.
- A batch of more than 20 test cases sent at once is refused from the 21st.
- Our own counter refusing does not switch to the backup model; only Cloudflare running out does.
- It has happened to the node: on 21 December Cloudflare's own allowance ran out (before the cap and the backup existed) and 6 of the
  node's Extract calls were refused between 08:00 and 11:00 UTC.

## Proposed fix (not built, not deployed)

1. **A reviewer key.** A request with the header `x-reviewer-key`, matched against a Worker secret, is counted in its own share of 2,000
   neurons and allowed 60 a minute. The key goes in the private submission form, never in the repository. The node keeps at least 6,000.
2. **A daily cap per address** of 500 neurons inside the public 2,000, so no single caller can use it all.
3. Say in the submission that calls through Telegraph are not capped, and run no direct tests of our own during judging.

It is a change to `packages/core` (`budget.ts`, `worker.ts`) and a redeploy of the three AI miners. No `miner.yaml` changes.
