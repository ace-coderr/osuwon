# Osuwon Footing

One endpoint, `/footing`, on the Intent `DNS_RECORD_LOOKUP_GENERAL` (the closest of the 137 live Intents). No language model at any point.

| Question | Send | Answer |
|---|---|---|
| Does this name have this record? | `name`, `record_type` | `result.has_record`, the records, TTL, time read |
| What do these organisations share? | `domains` (1 to 6) | providers by layer, shared ones, each record with TTL, time and strength |
| Who depends on provider X? | `domains`, `provider` | per domain: in use now, authorised to send email, verification record only, no record found |
| What if X is unavailable? | `domains`, `provider`, `duration` (`24h`, `7d`, `30d`) | a **simulation** of name lookup, website and incoming email |
| Disclosed supplier and customer links | `organisation`, `depth` | see "Disclosed links" below |
| Who could have been listed before an incident? | `incident`, `as_of` | see "Rewind" below |

Record types: A, AAAA, CNAME, MX, NS, TXT, SOA, CAA, SRV and PTR, which the registered file lists and the network's question
carries, and also NAPTR, DS, SSHFP, DNSKEY, TLSA, SVCB and HTTPS for direct callers. A PTR question takes an IPv4 or IPv6 address.

## What is read
NS, MX and TXT of each domain, and the CNAME chain and addresses of the domain itself and of `www.` plus the domain, each apart: they can sit with different providers. A and AAAA are read for up to 4 domains, A only for 5 or 6 (the 50-call limit of a request; a name is never guessed). Every record and map link carries the `hostname` it was read for. No other name is tried. SPF includes that name no known
provider, or that only forward other senders' records, are followed a few steps. Everything is asked of Cloudflare's 1.1.1.1 resolver over HTTPS. Nothing is scanned, probed or fetched from the domains themselves.

## Strength
- **in use now**: NS, MX or CNAME points there.
- **authorised to send email**: SPF permits it. That is permission, not proof of use.
- **verified at some point**: a TXT verification record. It does not show the service is still used.

## Records
Records of the same kind that point at one service are one entry, with the others under `also`. For SPF the entry's record is the term (`include:...`); each whole SPF record is listed once in `spf_records`. Addresses of one web name in one place are likewise one entry. Each record appears once, under its domain: `shared` and the provider query name the domains rather than copying records, the time read is given once per domain, and `map` says which provider each domain reaches.

## Providers
`src/providers.json` maps host suffixes and TXT prefixes to companies and carries a version. A record that matches nothing is reported as unknown. AI vendors are listed like any other provider, from the verification records they ask domain owners to publish.

## Address ranges
An address is matched to the ranges AWS (`ip-ranges.json`) and Cloudflare publish (`src/ranges.ts`). A compact dated copy is kept in Workers KV by the hourly job (`tools/feeds/refresh.mjs`), written when a list changes and once a day; `sources` in an answer gives its dates. A matched record names the range, the list's service and region. A region is given only where the list gives one; CDN services (CloudFront, Global Accelerator), global ranges and Cloudflare are `edge`, wherever the server behind them is. An address in no list is `unknown`.

Azure's and Google's lists are **not** used. Microsoft's site terms forbid copying what is obtained from it without a licence saying otherwise, and the download page names none. Google publishes its list on a path that its `robots.txt` closes to automated clients, which its terms ask them to follow. So an Azure or Google address is `unknown` here.

Checked 23 December on the apex and www of 15 organisations, expected answers committed first from a separate script (another resolver, its own matching): 30 of 30 providers and 30 of 30 AWS Sydney effects ([first run](../../tools/footing/first-23dec.json)). Both read the same two lists, so this checks the matching, not the lists.

## Outage simulation
Fixed rules in `src/outage.ts` apply published standards to the records read: RFC 1035 §3.2.1 (TTL), RFC 8767 §4 and §5 (expired records), RFC 9520 §3.2 (cached failures), RFC 1034 §5.3.3 (other name servers),
RFC 5321 §4.5.4.1 and §5.1 (mail retry and MX order), RFC 9111 §4.2.4 (saved pages). Each result says it is simulated and lists its assumptions and what would change it. No probabilities, costs or percentages.

The website is answered for each web name apart. `provider` also takes one region of AWS, such as `AWS Sydney` or `AWS ap-southeast-2`: only addresses AWS lists in that region count. A web name that answers from a CDN's edge, or at an address in no list, is `unknown`, and the answer says that a site behind a CDN may run in the region unseen, so "none found" is not "safe". The regions of mail hosts are not read.

## Disclosed links
`src/links.json` holds supplier and customer links from supplier and company statements, annual reports and government contract notices: who supplies what to whom, a short exact quotation, its address, the document date, the date checked and a status. `tools/links/check.mjs` re-opens every source, follows robots.txt, uses only sites whose terms were looked at (`tools/links/sources.json`) and removes any link whose words are no longer there.

`impact` answers `organisation` (a name or listed alias, or a service such as Bank@Post) in two separate lists:

- `relies_on_it`: who buys from it, then who buys from them.
- `sells_to_it`: who sells to it, then who sells to them. Their orders may be affected; what each one supplies is stated, and nothing says they all lose business.

Names are matched whole: the name held or a listed everyday one (`Woolies`, `Domino's`, `Ingham's`), with apostrophes and accents ignored. A well-known exchange code is read as its company too (`WOW`, `ASX:WOW` or `WOW.AX` for Woolworths Group), and the answer says so in `read_as`; a code that could mean something else (`ING`, `CRM`, `DASH`) is only offered. A short name that could mean someone else (`Toll`, `Treasury`, `Uber`) is never matched; the names held are offered in `similar_names`. Two names that may or may not be one company (`Asahi`, `Asahi Beverages`) are kept apart and each points to the other.

A path keeps one direction and each step reads it out ("A relies on B", or "A sells to B"). A supplier's other customers and a customer's other suppliers are not followed. Ended links are listed, not followed. The effect of a disruption is `unknown` unless a source states it, with the question that needs answering. Every answer shows how many links are held. For a named service only `relies_on_it` is answered.

An organisation carries an optional `lei` where one has been checked against GLEIF's own API (LEI data is CC0, read through that API as GLEIF's terms ask): Woolworths Group, Endeavour Group and Inghams Group, whose registration GLEIF lists as lapsed, which the answer says. The three identifiers were suggested by Anthony (Countersign).

## Terminal operators, listed apart
An `organisation` question also returns `result.operates_at`: who ran a container terminal at which capital city port **as of 2022**, from `src/operates.json`. An operator (DP World Australia, Patrick Terminals, Hutchison Ports Australia, Victoria International Container Terminal, Flinders Adelaide Container Terminal) gets its ports; a port gets its operators; anything else gets an empty list. Each entry carries `operator`, `port`, `city`, `as_of`, the exact sentence and the report's address. These are not supplier or customer links: they are read after both walks, appear in neither `relies_on_it`, `sells_to_it` nor the map, and so can never form a chain. Part of a name is offered in `similar_names`, not assumed.

Source: Productivity Commission 2022, *Lifting productivity at Australia's container ports*, Report no. 99 (dated 21 December 2022, released 9 January 2023), PDF page 94. © Commonwealth of Australia 2022, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The sentences are quoted unchanged; the fields around them are ours, and the Commission does not endorse this use. The sentences name cities; the port names are ours, Sydney being Port Botany as the report says. Collected by **Anthony** (Countersign), then checked against the report on 24 December 2026.

## Rewind
`incident` returns a result saved from one run; nothing is looked up when asked. There are two scored cases, `yotpo-2026-12` and `bazaarvoice-2026-11`, each run once. `tools/rewind/RULES.md` and `tools/rewind/RULES-bazaarvoice.md` were committed before their runs and each fixes the cut-off, the pages read, the detection rule, the shop lists (by hash) and the score. Without `as_of` the answer holds everything known today: every confirmation, company report and update, and the score, over evidence published before the case's cut-off. With `as_of`, nothing published after that date is shown: the evidence by its Common Crawl release, and every confirmation, company report and update by its own date; the score counts only the confirmations shown. An `organisation` question takes `as_of` too: only links whose documents had been published by then are walked, listed and counted. Shops confirmed by a public source are named with the page seen and the confirmation; all others are only counted. An unknown incident gets `available: false` and "Not available".

`woolworths-2026-12` is a second case and is **not scored**. It is labelled "Not blind. These links were collected after the attack; the documents were published before it." It lists the recorded links published before the first reported attack (4 December), in both directions, and what each company reported afterwards with a link and date; a link with no later report is `unknown`. The data is `src/cases.json`, with links taken from `src/links.json`. A company's sales figure and another company's earnings estimate are shown apart.

## Limits
- The lookups of one question have eight seconds together. A lookup still waiting then fails, and the answer says what was not read. A single-record question asks once more if its lookup fails.
- A missing link does not mean no dependency; the list is small.
- A chain of links does not show that a problem passes along it.
Public DNS shows only part of what an organisation uses. An address shows who announces it, not where the whole service runs: a company's own addresses, an anycast front or a reverse proxy not in the two lists all read as unknown. A resolver's TTL is the time left in its cache. Each domain is read on its own.

Every answer says: "A dependency is possible exposure, not evidence of an attack, outage or loss."
