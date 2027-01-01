# osuwon

32 small web services, called **miners**, that answer questions for AI agents on the Telegraph (Anjoman) test network, Season II Part 2, with the records behind them. An agent asks a question; Telegraph passes it to a miner registered for that kind of question, called an **Intent**; the miner answers with the sources it used, its limits and a hash. A matching hash shows the answer has not been altered since it was issued, not that it is correct. Òṣùwọ̀n is Yoruba for a scale or measure.

**32 are registered and all 32 are live** (30 read from the node on 28 December 2026, 06:58 UTC; lookalike and payee on 1 January 2027).

- **Demo video (3 min 18 s):** https://youtu.be/X6uGriypM_4
- **Status page:** https://ace-coderr.github.io/osuwon/ (read from the node when it opens)
- **Try a miner in the browser:** https://ace-coderr.github.io/osuwon/try/
- **Supplier map:** https://ace-coderr.github.io/osuwon/map/ — type a company and see who sells to it and who relies on it, up to three steps, drawn from Footing's live answer with the words behind each link
- **On X:** https://x.com/osuwon_xyz

## Run one miner

You need git and Node.js 24 or newer. The Gas miner needs no account, key or money: it reads two public endpoints.

```sh
git clone https://github.com/ace-coderr/osuwon
cd osuwon
npm ci
cd miners/osuwon-gas
npx wrangler dev
```

When it says it is ready, open http://localhost:8787/gas?chain=base. The answer gives the price, what each provider said, whether they agree, the sources, the limits and the hash.

Every miner starts the same way from its own folder, and its `SPEC.md` says what to send. Extract, Covenant and Classify use Cloudflare Workers AI, so running those needs a Cloudflare login. Threat, URL, CVE, Krona, Screening and Footing also keep lists or saved copies in Cloudflare KV, which starts empty on your machine, so some of their answers are thinner there than on the live miner. For Threat and URL, `node tools/feeds/seed.mjs threat --local` (or `url`), run from the repository root, fills the local copy of the blocklists.

Tests: `npm test` and `npm run typecheck`. Site: `node site/build.mjs` writes `site/dist`.

## The 32 miners

States as the node gave them on 27 December 2026, and for the last two on 1 January 2027. The status page reads them again when it opens.

| Miner | Intent | Registration | State |
|---|---|---|---|
| [threat](miners/osuwon-threat/SPEC.md) | THREAT_INTELLIGENCE_INDICATOR | 6719 | live, passed 1 of 1 |
| [url](miners/osuwon-url/SPEC.md) | URL_SCAN_VERDICT | 6720 | live, passed 3 of 3 |
| [extract](miners/osuwon-extract/SPEC.md) | CONTENT_EXTRACTION_GENERAL | 6716 | live, passed 4 of 5 |
| [covenant](miners/osuwon-covenant/SPEC.md) | CONTRACT_OBLIGATION_AUDIT_GENERAL | 6718 | live, no graded question |
| [cve](miners/osuwon-cve/SPEC.md) | CVE_LOOKUP_CVSS | 6665 | live, passed 1 of 1 |
| [classify](miners/osuwon-classify/SPEC.md) | TEXT_CLASSIFICATION_GENERAL | 6717 | live, no graded question |
| [cert](miners/osuwon-cert/SPEC.md) | SSL_VERIFICATION_CERT | 6896 | live, passed 1 of 1 |
| [krona](miners/osuwon-krona/SPEC.md) | FX_NOW_SEK | 6897 | live, passed 1 of 1 |
| [footing](miners/osuwon-footing/SPEC.md) | DNS_RECORD_LOOKUP_GENERAL | 7039 | live, no graded question |
| [registry](miners/osuwon-registry/SPEC.md) | CORPORATE_REGISTRY_LOOKUP_GENERAL | 7088 | live, passed 3 of 3 |
| [almanac](miners/osuwon-almanac/SPEC.md) | WEATHER_CHECK_TEMPERATURE | 7089 | live, passed 3 of 3 |
| [citation](miners/osuwon-citation/SPEC.md) | ACADEMIC_SEARCH_GENERAL | 7118 | live, passed 5 of 5 |
| [mailguard](miners/osuwon-mailguard/SPEC.md) | EMAIL_SECURITY_GENERAL | 7090 | live, no graded question |
| [storm](miners/osuwon-storm/SPEC.md) | STORM_ALERT_GENERAL | 7277 | live, passed 3 of 5 |
| [forecast](miners/osuwon-forecast/SPEC.md) | WEATHER_FORECAST_GENERAL | 7278 | live, no graded question |
| [screening](miners/osuwon-screening/SPEC.md) | SANCTIONS_SCREENING_MATCH_GENERAL | 7274 | live, no graded question |
| [unemployment](miners/osuwon-unemployment/SPEC.md) | MACRO_ECONOMIC_INDICATOR_GENERAL | 7275 | live, no graded question |
| [filings](miners/osuwon-filings/SPEC.md) | REGULATORY_FILING_MONITOR_GENERAL | 7276 | live, no graded question |
| [gas](miners/osuwon-gas/SPEC.md) | GAS_PRICE_GENERAL | 7280 | live, no graded question |
| [balance](miners/osuwon-balance/SPEC.md) | WALLET_BALANCE_CHECK_GENERAL | 7281 | live, passed 3 of 3 |
| [supply](miners/osuwon-supply/SPEC.md) | TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL | 7282 | live, passed 4 of 5 |
| [hashprice](miners/osuwon-hashprice/SPEC.md) | MINING_HASHPRICE_VERIFY_GENERAL | 7279 | live, passed 4 of 4 |
| [weather](miners/osuwon-weather/SPEC.md) | WEATHER_FORECAST_VERIFY_GENERAL | 7299 | live, passed 3 of 5 |
| [sla](miners/osuwon-sla/SPEC.md) | SLA_COMPLIANCE_GENERAL | 7292 | live, no graded question |
| [sensor](miners/osuwon-sensor/SPEC.md) | SENSOR_TELEMETRY_VERIFY_GENERAL | 7290 | live, no graded question |
| [tx](miners/osuwon-tx/SPEC.md) | ONCHAIN_TX_LOOKUP_GENERAL | 7291 | live, no graded question |
| [gridprice](miners/osuwon-gridprice/SPEC.md) | GRID_POWER_PRICE_GENERAL | 7300 | live, passed 2 of 3 |
| [travel](miners/osuwon-travel/SPEC.md) | TRAVEL_DISRUPTION_GENERAL | 7301 | live, passed 3 of 5 |
| [currency](miners/osuwon-currency/SPEC.md) | CURRENCY_EXCHANGE_CONVERT | 7302 | live, passed 2 of 2 |
| [knowledge](miners/osuwon-knowledge/SPEC.md) | TELEGRAPH_KNOWLEDGE_GENERAL | 7303 | live, passed 4 of 5 |
| [lookalike](miners/osuwon-lookalike/SPEC.md) | ADDRESS_POISONING_DETECTION_GENERAL | 7992 | live, no graded question |
| [payee](miners/osuwon-payee/SPEC.md) | PAYMENT_DESTINATION_VERIFY_GENERAL | 7993 | live, no graded question |

A registration number is not the same as being live. "No graded question" means the node accepted the miner without scoring a test answer.

- **CVE** was rejected three times on its answers, on 21 and 22 December, and once more on 22 December because its file had no schemas. It was accepted on 25 December with its answer laid out flat ([record](evidence/cve-6665-flat-25dec.md)).
- **Mailguard** was rejected on 24 December (2 of 3 questions answered, no graded answer passed) and resubmitted on 25 December. It was then accepted with no graded question, because the node could not validate it within 24 hours ([record](evidence/mailguard-rejection.md)).
- **Sensor** was accepted with no graded question on 27 December: the node says it could not be validated on its side within 24 hours ("last cause: ours").
- **SLA** ("last cause: grade_error") and, with "last cause: adapter", **Filings**, **Unemployment**, **Transaction**, **Forecast**, **Gas** and **Screening** were accepted the same way later that day, with no graded question.
- **Grid Price** was rejected on 26 December with 1 of 4 graded answers ([record](evidence/gridprice-rejection.md)); it was resubmitted on 27 December and accepted on 28 December, with 2 of 3 graded questions passed.

Covenant's risk level is an AI model's judgement. On 20 contracts committed with a pass mark before being run once, 17 levels were right and 9 of 10 risky ones caught, against marks of 16 and 9 ([record](evidence/covenant-risk-run.txt)). The judge's instructions and the contracts were both drafted with AI, so this is not an independent test. The word list it replaced caught none of 10 ([record](evidence/covenant-blind-run.txt)), and higher scores we recorded for that list (0.993, 1.000) were partly tuned on our own rows.

How each group was tested before it was registered: [storm to filings](evidence/b1.md), [gas to transaction](evidence/b2.md), [grid price to knowledge](evidence/b3.md), [lookalike and payee](evidence/new-intents.md). One more miner, for asset reserves, was built and then dropped because the data source's terms are unclear ([why](evidence/b3.md#reserve-built-then-dropped)). Records of every other check are in [evidence](evidence).

Uptime: one real question to every miner from outside Cloudflare, about every 45 minutes, on the [uptime-log branch](https://github.com/ace-coderr/osuwon/tree/uptime-log).

## Paid use

The node's blocks list every paid call. Up to block 304 (29 December, 19:08 UTC) our miners had 556: 475 from 11 outside wallets and 81 from our own two (39 from our paying wallet and 42 from our second, which pays for Telegraph Cascade's calls; Cascade's calls are our own use), all in test USDC at $0.01 a call. The demo video's 470 outside calls was the count by 28 December. Our paying wallet has paid for a test call to 29 of the 30 miners; Filings is the one without.

**Most of it is one user calling one miner.** Of Footing's 455 outside calls, AdversarialEval made 435 (96%), Faultline 12, Truvian 3, Knock-on 1, Countersign 1, and two wallets we cannot name 2 and 1. Truvian is our partner, and all five named users are fellow builders in Telegraph Cascade, which we restored on 27 December and whose calls we pay for ([who built what](https://github.com/ace-coderr/telegraph-cascade#who-built-what)). Payments have gone both ways: from block 291 to 304 our second wallet paid AdversarialEval's miners for 30 calls, Truvian's for 41, Countersign's for 16 and Knock-on's author's for 3. Outsiders also paid for Knowledge (9 calls from one wallet), Registry (3), Extract, Threat and URL (1 each), and on 29 December for Almanac (3 calls, one wallet) and Tx (2 calls, one wallet). We do not know who holds those two wallets.

Tables per miner and payer, and the script that repeats the count: [evidence/paid-usage.md](evidence/paid-usage.md). The rewards claimed from those calls: [evidence/rewards.md](evidence/rewards.md).

## Licence

Our own code is under the [MIT licence](LICENSE). The data the miners read, the models and the libraries keep their own terms, recorded in [LICENSES.md](LICENSES.md). The fonts in `site/assets/fonts` are under the SIL Open Font Licence, kept beside them.

## Records

- [RULES.md](RULES.md): prizes, judging, MCP evidence and submission fields
- [evidence/pool.md](evidence/pool.md): what we added to the pool, and a disclosure; the questions and answers are no longer in this repository
- [Uptime](https://ace-coderr.github.io/osuwon/evidence/#uptime): a `/health` reading of eight of the miners every 30 minutes by a Cloudflare cron ([tools/uptime](tools/uptime/worker.ts)); logging began on 22 December
- [INTENT_PROPOSALS.md](INTENT_PROPOSALS.md): how new Intents work, with two drafts
- [MCP_EVIDENCE.md](MCP_EVIDENCE.md): every MCP call, with receipts for the paid ones; a linked receipt opens the node’s own record of the call
- [CHAIN.md](CHAIN.md): contract address, bonds, live endpoints, free-tier limits
- [LICENSES.md](LICENSES.md): data and library licences for a paid service
