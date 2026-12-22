# Phase 3: two new no-AI miners (2026-12-21)

> The test cases and contracts behind these results were drafted with AI (note added 2026-12-22).

Built: `osuwon-threat` (THREAT_INTELLIGENCE_INDICATOR) and `osuwon-url` (URL_SCAN_VERDICT). **Not built: `osuwon-hash`** (MALWARE_DETECTION_HASH).
No Workers AI, no key, no wallet touched. Not registered: registration is the user's step through the Chrome panel.

## Intent schemas, read live from the node on 2026-12-21
All three are class `hybrid`; comparator 3 (boolean exact match), tolerance 0 bps; fusion low 3000, pass 7000, span 5000, floor 1000.
| Intent | Request | Scored field | Fixed questions |
|---|---|---|---|
| THREAT_INTELLIGENCE_INDICATOR (generic, 24 miners) | `indicator` | `malicious` | 8.8.8.8, 1.1.1.1, 185.220.101.4, malware.wicar.org |
| URL_SCAN_VERDICT (adapter 1110, 27 miners) | `url` | `safe` | https://www.google.com/, https://example.com/, http://malware.wicar.org/data/eicar.com |
| MALWARE_DETECTION_HASH (adapter 1204, 21 miners) | `indicator` | `malicious` | the EICAR SHA-256 275a021b…fd0f, the empty-file SHA-256 e3b0c442…b855 |

## Why osuwon-hash stops
The Intent asks for CIRCL hashlookup plus at least one other independent source that is keyless and allowed for commercial use. None was found:
abuse.ch (MalwareBazaar, URLhaus) needs an Auth-Key since 21 Oct 2026; VirusTotal, MalShare, AlienVault OTX and Hybrid Analysis need keys;
Team Cymru's Malware Hash Registry needs a Data Services Agreement, forbids redistributing raw data, and in a test flagged the empty-file
MD5 at 91%, which fails the fixed question. The only incumbent that is right on both fixed hashes, `guardwire-malware-detection`, already
uses CIRCL, so a CIRCL-only miner would be a near-duplicate wrapper. (`osuwon-threat` does answer a hash from CIRCL, as one of its indicator types.)

## What the incumbents returned (paid asks, 11 asks, $0.11 of the $0.20 cap)
- `zk-threat-verdict` (THREAT_INTELLIGENCE_INDICATOR): 185.220.101.4 **not malicious** (it checks Spamhaus DROP and Feodo only); malware.wicar.org malicious; 8.8.8.8 not malicious. One fixed question wrong.
- `counterproof-url-scan` (URL_SCAN_VERDICT): the WICAR link unsafe, example.com safe. Right on the fixed set; its sources include URLhaus, which is not allowed for paid use (LICENSES.md).
- `guardwire-malware-detection` (MALWARE_DETECTION_HASH): EICAR yes, empty file no. Right.

## Tests
| Check | threat | url |
|---|---|---|
| Unit and Worker tests (`npm test`), fake lists and fake resolver | 13 | 11 |
| Fixed scoring questions, live Worker (`tools/node-check/dec21c-fixed`) | 4 / 4 | 3 / 3 |
| Unseen questions, live Worker, expected values set before the run (`tools/node-check/dec21c`) | 10 / 10 | 10 / 10 |
| Local hostile fuzz (`tools/audit/fuzz-feeds.mjs`): 24,000 requests | no 5xx, none over 250 ms, no host fetched but the two resolvers and CIRCL | same |
| Live hostile requests (`tools/audit/live-feeds.mjs`): 24 cases | all typed | all typed |

The audit found one defect in the first build: `osuwon-url` let characters DNS does not carry (`$ ( ' = ; \``, a leading hyphen) into a resolver
query. They were URL-encoded, so nothing was injected, but a junk lookup went to Cloudflare. The host is now checked against DNS name rules
before any lookup (`isDnsName` in packages/feeds/src/doh.ts, and in the URL parser), with a test.

## CPU, measured live with `wrangler tail` (tools/cpu/measure.mjs): 30 requests each, the first right after a deploy
| | events | p50 | p95 | max |
|---|---|---|---|---|
| osuwon-threat (mixed addresses, domains, hash, CVEs, URLs, two longest inputs) | 29 | 2 ms | 6 ms | 9 ms |
| osuwon-url (benign and unsafe links, two longest inputs) | 28 | 2 ms | 7 ms | 7 ms |

A cold start reads the list from KV and is the slowest request. The first build stored the IPsum table as a 655 KB hash table and scanned every slot
on load: cold requests cost 10 to 15 ms. It is now a sorted table of 214 KB read as it is: cold 6 to 9 ms. An earlier run of osuwon-url showed 24 ms
for its first request; that was the old table.

### The list refresh no longer runs in the Workers
Measured live while it still ran as a Worker cron (every 3 minutes for a while), each on a cold isolate:
| Feed | CPU |
|---|---|
| Tor exit list | 3 to 10 ms |
| CISA KEV | 17 to 22 ms |
| IPsum (levels 2 and 3) | 33 to 68 ms |
That is over the Free plan's 10 ms, so the refresh was moved out: an hourly GitHub Actions workflow (`.github/workflows/refresh-feeds.yml`, `tools/feeds/refresh.mjs`)
downloads and indexes the lists and writes them to the same KV keys through the Cloudflare API. Both Workers have `crons = []` and no `scheduled` handler; they only read KV.
`node tools/feeds/seed.mjs threat|url` still reloads the lists by hand with wrangler.

## Lists in KV (namespaces osuwon-threat-lists, osuwon-url-lists)
Seeded 2026-12-21 from the live sources: IPsum 42,782 addresses (levels 2 and 3), Tor 1,345, KEV 1,861 rows.

## First run of the GitHub Actions refresh (2026-12-21 09:18 UTC, workflow_dispatch, 9 s)
IPsum 42,782 entries, Tor 1,346, KEV 1,861 all `ok`; 2 KV writes changed, 2 unchanged. `/health` afterwards: threat lists `age_hours` 0 (ipsum, tor, kev), url `ipsum` 0
(they read 0.3 to 1.0 before the run). The fixed questions passed again live: threat 4/4, url 3/3.
