# osuwon

Miners for AI agents on the Telegraph (Anjoman) test network, Season II Part 2, with the research behind them. **30 are registered and 21 of them are live** (read from the node on 27 December 2026). Each answer names the sources it used, states its limits and carries a hash; a matching hash shows the answer has not been altered since it was issued, not that it is correct.

**Status page: https://ace-coderr.github.io/osuwon/** (read from the node when it opens)

**Supplier map: https://ace-coderr.github.io/osuwon/map/** — type a company and see who sells to it and who relies on it, up to three steps, drawn from Footing's live answer with the words behind each link.

**On X: https://x.com/osuwon_xyz**

On 26 December 2026 all thirteen were live. Mailguard, rejected on 24 December and resubmitted on 25 December, was accepted without a graded question: the node said it could not validate it on its side within 24 hours. CVE was rejected on 21 and 22 December and accepted on 25 December with its answer laid out flat ([record](evidence/cve-6665-flat-25dec.md)). Footing was made routable without a graded question, and the network has scored it since.

| Miner | Intent | Registration |
|---|---|---|
| [threat](miners/osuwon-threat/SPEC.md) | THREAT_INTELLIGENCE_INDICATOR | 6719 |
| [url](miners/osuwon-url/SPEC.md) | URL_SCAN_VERDICT | 6720 |
| [extract](miners/osuwon-extract/SPEC.md) | CONTENT_EXTRACTION_GENERAL | 6716 |
| [covenant](miners/osuwon-covenant/SPEC.md) | CONTRACT_OBLIGATION_AUDIT_GENERAL | 6718 |
| [cve](miners/osuwon-cve/SPEC.md) | CVE_LOOKUP_CVSS | 6665, live (passed 1 of 1, 25 December) |
| [classify](miners/osuwon-classify/SPEC.md) | TEXT_CLASSIFICATION_GENERAL | 6717 |
| [cert](miners/osuwon-cert/SPEC.md) | SSL_VERIFICATION_CERT | 6896 |
| [krona](miners/osuwon-krona/SPEC.md) | FX_NOW_SEK | 6897 |
| [footing](miners/osuwon-footing/SPEC.md) | DNS_RECORD_LOOKUP_GENERAL | 7039, live |
| [registry](miners/osuwon-registry/SPEC.md) | CORPORATE_REGISTRY_LOOKUP_GENERAL | 7088, live (passed 3 of 3) |
| [almanac](miners/osuwon-almanac/SPEC.md) | WEATHER_CHECK_TEMPERATURE | 7089, live (passed 3 of 3) |
| [citation](miners/osuwon-citation/SPEC.md) | ACADEMIC_SEARCH_GENERAL | 7118, live (passed 5 of 5) |
| [mailguard](miners/osuwon-mailguard/SPEC.md) (rejected 24 December, resubmitted 25 December) | EMAIL_SECURITY_GENERAL | 7090, live, accepted with no graded question (first answered 2 of 3, passed 0 of 3) |

Covenant's risk level is an AI model's judgement. On 20 contracts committed with a pass mark before being run once, 17 levels were right and 9 of 10 risky ones caught, against marks of 16 and 9 ([record](evidence/covenant-risk-run.txt)). The judge's instructions and the contracts were both drafted with AI, so this is not an independent test. The word list it replaced caught none of 10 ([record](evidence/covenant-blind-run.txt)), and higher scores we recorded for that list (0.993, 1.000) were partly tuned on our own rows.

A registration number is not the same as being live: the status page says which the node has accepted. Read from the node on 27 December 2026 at 08:15 UTC, 21 of the 30 miners were live: the thirteen above, storm (7277, passed 3 of 5), hashprice (7279, 4 of 4), balance (7281, 3 of 3), supply (7282, 4 of 5), weather (7299, 3 of 5), travel (7301, 3 of 5), currency (7302, 2 of 2) and knowledge (7303, 4 of 5). Gridprice (7300) was rejected on 26 December with 1 of 4 graded answers ([record](evidence/gridprice-rejection.md)). The other eight are registered and waiting for the node's validation.

Five more miners are built, deployed and registered ([how they were tested](evidence/b1.md)): [storm](miners/osuwon-storm/), [forecast](miners/osuwon-forecast/), [screening](miners/osuwon-screening/), [unemployment](miners/osuwon-unemployment/) and [filings](miners/osuwon-filings/).

A second batch of eight is built and deployed, all registered ([how they were tested](evidence/b2.md)): [gas](miners/osuwon-gas/), [balance](miners/osuwon-balance/), [supply](miners/osuwon-supply/), [hashprice](miners/osuwon-hashprice/), [weather](miners/osuwon-weather/), [sla](miners/osuwon-sla/), [sensor](miners/osuwon-sensor/) and [tx](miners/osuwon-tx/).

A third batch of four is registered ([how they were tested](evidence/b3.md)): [gridprice](miners/osuwon-gridprice/), [travel](miners/osuwon-travel/) (United States only), [currency](miners/osuwon-currency/) and [knowledge](miners/osuwon-knowledge/). A fifth, asset reserves, was built and then dropped because the data source's terms are unclear ([why](evidence/b3.md#reserve-built-then-dropped)).

Uptime: one real question to every miner from outside Cloudflare, about every 45 minutes, on the [uptime-log branch](https://github.com/ace-coderr/osuwon/tree/uptime-log).

Tests: `npm ci`, `npm test`, `npm run typecheck`. Site: `node site/build.mjs` writes `site/dist`. Records of every check are in [evidence](evidence).

## Licence

Our own code is under the [MIT licence](LICENSE). The data the miners read, the models and the libraries keep their own terms, recorded in [LICENSES.md](LICENSES.md). The fonts in `site/assets/fonts` are under the SIL Open Font Licence, kept beside them.

## Research

- [GO_NO_GO.md](GO_NO_GO.md): what to do, ranked by chance of an award per day of work
- [RULES.md](RULES.md): prizes, judging, MCP evidence and submission fields
- [MINER_GAPS.md](MINER_GAPS.md): weak Intents, with proof and feasibility
- [ADAPTERS.md](ADAPTERS.md): CODE_PATCH_VERIFY and SECURITY_REVIEW adapters
- [POOL.md](POOL.md): evaluation-pool rules and current contributor counts
- [evidence/pool.md](evidence/pool.md): what we added to the pool, and a disclosure; the questions and answers are no longer in this repository
- [Uptime](https://ace-coderr.github.io/osuwon/evidence/#uptime): a `/health` reading of each registered miner every 30 minutes by a Cloudflare cron ([tools/uptime](tools/uptime/worker.ts)); logging began on 22 December
- [INTENT_PROPOSALS.md](INTENT_PROPOSALS.md): how new Intents work, with two drafts
- [SECURITY.md](SECURITY.md): notes on the contracts challenge (not this repo's security policy)
- [MCP_EVIDENCE.md](MCP_EVIDENCE.md): every MCP call, with receipts for the paid ones; a linked receipt opens the node’s own record of the call
- [CHAIN.md](CHAIN.md): contract address, bonds, live endpoints, free-tier limits
- [LICENSES.md](LICENSES.md): data and library licences for a paid service
