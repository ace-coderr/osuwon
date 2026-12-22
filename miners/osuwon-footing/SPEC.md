# Osuwon Footing

One endpoint, `/footing`, on the Intent `DNS_RECORD_LOOKUP_GENERAL` (the closest of the 137 live Intents). No language model at any point.

| Question | Send | Answer |
|---|---|---|
| Does this name have this record? | `name`, `record_type` | `result.has_record`, the records, TTL, time read |
| What do these organisations share? | `domains` (1 to 6) | providers by layer, shared ones, each record with TTL, time and strength |
| Who depends on provider X? | `domains`, `provider` | per domain: in use now, authorised to send email, verification record only, no record found |
| What if X is unavailable? | `domains`, `provider`, `duration` (`24h`, `7d`, `30d`) | a **simulation** of name lookup, website and incoming email |
| Disclosed supplier and customer links | `organisation`, `depth` | not built yet |

## What is read
NS, MX and TXT of each domain, and the CNAME chain of `www.` plus the domain (a subdomain is also read as given). No other name is tried. SPF includes that name no known
provider, or that only forward other senders' records, are followed a few steps. Everything is asked of Cloudflare's 1.1.1.1 resolver over HTTPS. Nothing is scanned, probed or fetched from the domains themselves.

## Strength
- **in use now**: NS, MX or CNAME points there.
- **authorised to send email**: SPF permits it. That is permission, not proof of use.
- **verified at some point**: a TXT verification record. It does not show the service is still used.

## Records
Records of the same kind that point at one service are one entry, with the others under `also`. For SPF the entry's record is the term (`include:...`); each whole SPF record is listed once in `spf_records`.

## Providers
`src/providers.json` maps host suffixes and TXT prefixes to companies and carries a version. A record that matches nothing is reported as unknown. Verification records of AI vendors are not listed and show as unknown.

## Outage simulation
Fixed rules in `src/outage.ts` apply published standards to the records read: RFC 1035 §3.2.1 (TTL), RFC 8767 §4 and §5 (expired records), RFC 9520 §3.2 (cached failures), RFC 1034 §5.3.3 (other name servers),
RFC 5321 §4.5.4.1 and §5.1 (mail retry and MX order), RFC 9111 §4.2.4 (saved pages). Each result says it is simulated and lists its assumptions and what would change it. No probabilities, costs or percentages.

## Limits
Public DNS shows only part of what an organisation uses. A resolver's TTL is the time left in its cache. Each domain is read on its own.

Every answer says: "A dependency is possible exposure, not evidence of an attack, outage or loss."
