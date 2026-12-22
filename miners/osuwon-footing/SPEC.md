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

## What is read
NS, MX and TXT of each domain, and the CNAME chain of `www.` plus the domain (a subdomain is also read as given). No other name is tried. SPF includes that name no known
provider, or that only forward other senders' records, are followed a few steps. Everything is asked of Cloudflare's 1.1.1.1 resolver over HTTPS. Nothing is scanned, probed or fetched from the domains themselves.

## Strength
- **in use now**: NS, MX or CNAME points there.
- **authorised to send email**: SPF permits it. That is permission, not proof of use.
- **verified at some point**: a TXT verification record. It does not show the service is still used.

## Records
Records of the same kind that point at one service are one entry, with the others under `also`. For SPF the entry's record is the term (`include:...`); each whole SPF record is listed once in `spf_records`. Each record appears once, under its domain: `shared` and the provider query name the domains rather than copying records, the time read is given once per domain, and `map` says which provider each domain reaches.

## Providers
`src/providers.json` maps host suffixes and TXT prefixes to companies and carries a version. A record that matches nothing is reported as unknown. AI vendors are listed like any other provider, from the verification records they ask domain owners to publish.

## Outage simulation
Fixed rules in `src/outage.ts` apply published standards to the records read: RFC 1035 §3.2.1 (TTL), RFC 8767 §4 and §5 (expired records), RFC 9520 §3.2 (cached failures), RFC 1034 §5.3.3 (other name servers),
RFC 5321 §4.5.4.1 and §5.1 (mail retry and MX order), RFC 9111 §4.2.4 (saved pages). Each result says it is simulated and lists its assumptions and what would change it. No probabilities, costs or percentages.

## Disclosed links
`src/links.json` holds supplier and customer links from supplier and company statements, annual reports and government contract notices: who supplies what to whom, a short exact quotation, its address, the document date, the date checked and a status. `tools/links/check.mjs` re-opens every source, follows robots.txt, uses only sites whose terms were looked at (`tools/links/sources.json`) and removes any link whose words are no longer there.

`impact` answers `organisation` (a name or listed alias, or a service such as Bank@Post) in two separate lists:

- `relies_on_it`: who buys from it, then who buys from them.
- `sells_to_it`: who sells to it, then who sells to them. Their orders may be affected; what each one supplies is stated, and nothing says they all lose business.

A path keeps one direction and each step reads it out ("A relies on B", or "A sells to B"). A supplier's other customers and a customer's other suppliers are not followed. Ended links are listed, not followed. The effect of a disruption is `unknown` unless a source states it, with the question that needs answering. Every answer shows how many links are held. For a named service only `relies_on_it` is answered.

## Rewind
`incident` returns a result saved from one run; nothing is looked up when asked. `tools/rewind/RULES.md` was committed before the run and fixes the cut-off, the pages read, the detection rule, the shop lists (by hash) and the score. `as_of` shows only evidence whose Common Crawl release had been published by that date. Shops confirmed by a public source are named with the page seen and the confirmation; all others are only counted. An unknown incident gets `available: false` and "Not available".

`woolworths-2026-12` is a second case and is **not scored**. It is labelled "Not blind. These links were collected after the attack; the documents were published before it." It lists the recorded links published before the first reported attack (4 December), in both directions, and what each company reported afterwards with a link and date; a link with no later report is `unknown`. The data is `src/cases.json`, with links taken from `src/links.json`. A company's sales figure and another company's earnings estimate are shown apart.

## Limits
- A missing link does not mean no dependency; the list is small.
- A chain of links does not show that a problem passes along it.
Public DNS shows only part of what an organisation uses. A resolver's TTL is the time left in its cache. Each domain is read on its own.

Every answer says: "A dependency is possible exposure, not evidence of an attack, outage or loss."
