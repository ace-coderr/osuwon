# Lists cut before they were read: found and fixed, 28 December 2026

A resolver hands back the records of a name in any order it likes, and the order changes from call to call. Some of our code cut such a list first and read it afterwards.

## What was wrong

| Miner | What it did | Since |
|---|---|---|
| osuwon-footing, a question about domains | Read 60 TXT records, 12 NS, 12 MX and 8 addresses of each web name. `woolworths.com.au` has 91 TXT records, so when its SPF record came after the 60th the answer said "No SPF record.", which was false. The providers found also changed from call to call. | first version, 22 December |
| osuwon-footing, one record lookup | Returned 20 records at random and did not say there were more. An SPF record could be missing. | first version, 22 December |
| osuwon-footing, simulated outage | Showed 3 records, and only the first of records folded together, without saying how many there were. | first version, 22 December |
| osuwon-mailguard | Returned at most 30 records without saying so, in the resolver's order; MX hosts of equal priority changed places. Its SPF, DMARC and MX judgements read every record. | first version, 24 December |
| osuwon-url | Checked at most 16 addresses of a name against the blocklist, so a listed address beyond them could be missed. | first version, 21 December |

Answers given by these miners before the fix, including paid ones, can carry these faults for any name whose list was longer than the limit.

## What is fixed

- Every record is read before anything is decided. "No SPF record." is said only when every TXT record was read; an answer the resolver marks as cut short counts as a failed lookup.
- Records are put in one order before anything reads or shortens them: MX by priority then name, TXT with SPF first and then by text, everything else by name.
- A shortened list says so with the real number, for example "Showing 20 of 91 TXT records, SPF first."
- In these three miners' DNS and link answers, `sha256` now leaves out the read times and TTLs, so the same records give the same `sha256`. The answer's `limits` say so, and the [site's check](../site/assets/receipt.js) applies the same rule. Answers recorded earlier still check under the earlier rule.

## Checked

Tests shuffle 91 TXT records, with the SPF record in the last place, and expect one answer. After the deploy each path was called 10 times for `woolworths.com.au`: Footing's domain question, TXT lookup and MX lookup, Mailguard's TXT lookup and the URL check. Each gave one `sha256` in all 10, and SPF was found every time it was asked about.

A name served from a content network can still be given different addresses at different times. That is a different answer, not a different order.

## What of ours it touches

As the records stand on 28 December, none of the domains behind our recorded answers, our blind test or our own recorded calls was over a limit. One call by another team, [recorded here](../MCP_EVIDENCE.md), asked about `woolworths.com.au`: its answer found the SPF record but had read 60 of the 91 TXT records, so providers may be missing from it.
