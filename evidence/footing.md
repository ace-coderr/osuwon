# Osuwon Footing: how it was checked

## Intent
`DNS_RECORD_LOOKUP_GENERAL` is the closest of the 137 live Intents (checked 22 December 2026). None covers shared providers, outages or supplier links. The dependency questions are extra parameters on the same endpoint.

## Providers and simulated outage, on ten organisations not used in building
Expected answers were written and committed before the first run (`tools/footing/expected-22dec.json`).

| | First run, unchanged | After fixes (same ten, so no longer blind) |
|---|---|---|
| DNS host | 10/11 | 11/11 |
| Incoming mail | 9/9 | 9/9 |
| Website | 10/10 | 10/10 |
| Email senders (SPF) | 8/15 | 15/15 |
| Verification records | 55/76 | 71/76 |
| Outage cases | 30/30 | 30/30 |
| Ordinary DNS questions | 10/10 | 10/10 |

The first run named no wrong provider (`blind-first-22dec.json`). The remaining misses in those runs were AI vendors' verification records. Those vendors were added to the provider list afterwards; the scores above are left as they were measured.

## Disclosed links
As first published (the list has grown since: 93 links on 24 December, in links.json). 36 links: 22 government contract notices, 10 official statements, 2 annual reports, 2 supplier pages. 31 current, 4 unclear, 1 historical.

| Organisation | Its recorded suppliers | Recorded as supplying |
|---|---|---|
| Woolworths Group | 4 | 1 |
| Australia Post | 4 | 7 |
| NAB | 2 | 1 |
| Bunnings | 3 | 2 |
| Department of Home Affairs | 14 | 0 |

- **Sources.** `tools/links/check.mjs` re-opens each one and confirms the words. Sites whose terms forbid automated access, or that refuse it, are not used (`tools/links/sources.json`). One link was removed because its site refused the checker (`removed.json`). The terms of `media.bunnings.com.au` could not be read, since the site that holds them shows a bot check; its robots.txt allows the page.
- **Chains.** Fifteen cases, written and committed before the first run: 15/15 (`tools/links/first-22dec.json`). They cover two-step chains, a service name, unknown companies and look-alike names. Loops are tested on made-up links in the unit tests.
- **Extract miner.** Tried on ten source passages: supplier right in 9, customer in 7, what is supplied in 8, all three in 6. It swapped supplier and customer once. Every link was therefore written and read by hand.

## Audit
Fixed: failed lookups that read as "no record"; a shared-provider summary that hid live use; a simulated outage that read like fact; a multi-year deal and an undated page shown as current; generic words ("software") matching as a service; a chain through unrelated services worded as a plain dependency.

## Limits
Public DNS and public documents show a small part of what an organisation depends on. A simulation is not a forecast. A dependency is possible exposure, not evidence of an attack, outage or loss.
