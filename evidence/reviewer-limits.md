# Can a reviewer calling the AI miners directly be refused? (built and deployed 2026-12-22)

Calls made through Telegraph are not held to any of the limits below except the day's 10,000 neurons. The Workers know the node by its address,
and the call log confirms it: our paid calls through Telegraph arrived from that address (`13.237.89.59`, client `Go-http-client/1.1`).

| Direct calls to Extract, Classify, Covenant | Requests a minute, per address | Daily neurons |
|---|---|---|
| With the reviewer key | 60 | 2,000 of their own |
| Without it | 20 | 2,000 shared by everyone else, at most 500 from one address |

The node keeps at least 6,000 of the day's 10,000.

**Using the key.** Send it in the header `x-reviewer-key`. It is in the private submission form, not in this repository:

```
curl -s https://osuwon-classify.ace-won.workers.dev/classify -H "content-type: application/json" -H "x-reviewer-key: $KEY" -d '{"text":"...","categories":"a, b"}'
```

## What the shares hold

From the offline measurement in [neurons-and-backup.md](neurons-and-backup.md), by the reserve the counter takes before a call:

| Miner | Usual request | Dearest measured | Requests in 2,000 (usual / dearest) | In 500 |
|---|---|---|---|---|
| Covenant (risk judge, measured later on 22 December) | 16 to 19 | 121, a contract of 5,958 characters | about 105 to 125 / 16 | about 26 to 31 / 4 |
| Classify | 2.5 | more when the two readings differ | about 800 | about 200 |
| Extract | 12.4 to 20.9 | 48.7 | about 95 to 160 / 41 | about 24 to 40 / 10 |

## Checked live

At about 14:00 UTC on 2026-12-22 each of the three miners answered one call with the key and one without. The counter rows that day then read
18.09 neurons under `reviewer` and 17.79 under `public` and under the calling address. The ceilings themselves, the clearing of earlier days'
addresses and the 61st request in a minute are covered by tests (`packages/core/test/budget.test.ts`), not exercised live.

## Still true

- Four addresses at their cap use up the whole public share; the reviewer share is not touched by that.
- Our own counter refusing does not switch to the backup model; only Cloudflare running out does.
- On 21 December, before these limits existed, Cloudflare's allowance ran out and 6 of the node's Extract calls were refused.
