# Miner gaps: weak incumbents on existing Intents (2026-12-20)

**Proof** codes (W3, P17, R2) are rows in [MCP_EVIDENCE.md](MCP_EVIDENCE.md). **Score** is the #1 miner's ranking score, epoch 234 or 235.

## How to read this

- 97 of 136 Intents had a readable #1; 33 of those were below 0.95. The other 39 are **unread, not strong**: the node had not ranked them yet in this epoch.
- A low score is not the same as a wrong answer. The #1 on EMBEDDING_GENERATION scores 0.848 and returns Hacker News item ids.
- **Fits 10 ms** is a design judgement; nothing was built or measured. On Workers, time spent waiting on `fetch` or a Workers AI call is not CPU time. Parsing large bodies is.
- **GO**: build. **STRETCH**: build only after the named condition is cleared. **NO-GO**: skip.
- Workers AI is free up to 10,000 Neurons a day, shared by all services on the account.

## Correction (2026-12-20, 14:52 UTC)

15 of the 33 "weak" scores came from the previous epoch's `GET /api/miners` data, which is **incomplete**: it can omit the real #1. Treat those rows as unproven.

| Row below | Claimed | Current `telegraph_ranking`, epoch 235 |
|---|---|---|
| TRAVEL_DISRUPTION | 0.058, weak | **txlens 0.995**, trav-taf 0.828: **not weak** (W60: txlens's answer is unsourced) |
| TEXT_CLASSIFICATION | 0.436 | Not ranked yet: unknown |
| CVE_LOOKUP_CVSS | 0.525 | Not ranked yet: unknown |
| EMAIL_SECURITY | 0.945 | a1-preflight 0.958: not below 0.95 |

CONTRACT_OBLIGATION_AUDIT (0.054), TELEGRAPH_KNOWLEDGE (0.610) and CONTENT_EXTRACTION (0.915) are confirmed by the current ranking.

## Ranked list

| Rank | Intent | #1 score | Proof | Source and licence | Fits 10 ms | Call |
|---|---|---|---|---|---|---|
| 1 | CONTRACT_OBLIGATION_AUDIT | 0.054 | W17, W18 failed (503); R3 returned a list of US agencies | Workers AI model on the text sent; no outside data | Yes | **GO** |
| 2 | TRAVEL_DISRUPTION | 0.058 | W19, W20 failed; R4 returned `[]` | FAA airport status (US only; US federal, terms not read) | Yes, small XML | **GO** |
| 3 | TEXT_CLASSIFICATION | 0.436 | W29 failed (503) | Workers AI model; check the model licence | Yes | **GO** |
| 4 | CVE_LOOKUP_CVSS | 0.525 | W30 was **right** (10.0, critical), so the room is in score, not correctness | NVD API (notice required), CISA KEV (CC0) | Yes | **GO** |
| 5 | TELEGRAPH_KNOWLEDGE | 0.610 | W31 said there is no fixed miner bond (the docs say $1); W32 returned HN ids | Public docs. The docs repo has **no licence file**: answer in own words and link | Yes, small index | **GO** |
| 6 | CONTENT_EXTRACTION | 0.915 | W46 returned every field empty on a receipt; W47 was right | Workers AI model on the text sent | Yes | **GO** |
| 7 | EMAIL_SECURITY | 0.945 | W55, R7 rejected a plain question ("record_type is required") | DNS over HTTPS (1.1.1.1; Cloudflare website terms, not read in detail) | Yes | **GO** |
| 8 | LLM_OUTPUT_EVALUATION | 0.937 | W52, W53 were right; no gap, only a cheap extra service | Workers AI model | Yes | **GO** (low priority) |
| 9 | TASK_EXECUTION_QUALITY | 0.901 | W43 right; W44 misread the output | Workers AI model plus schema checks in code | Yes | **GO** (low priority) |
| 10 | TEXT_TO_SPEECH | 0.017 | W11, W12 returned BBC News RSS instead of audio | Workers AI MeloTTS (about 500 audio minutes a day free) | Likely for short text; base64 of long audio is the risk | **STRETCH**: no schema |
| 11 | SPEECH_TO_TEXT | 0.051 | W15 returned RSS; W16 returned paper search results | Workers AI Whisper (about 240 audio minutes a day free) | Only for short clips; measure first | **STRETCH**: no schema |
| 12 | EMBEDDING_GENERATION | 0.848 | W35, W36 returned ids and RSS, no vector | Workers AI BGE | Yes | **STRETCH**: no schema |
| 13 | SEMANTIC_SIMILARITY | 0.918 | W49 was right; the incumbent is good | Workers AI BGE | Yes | **STRETCH**: no schema |
| 14 | ONCHAIN_TX_LOOKUP | 0.002 | W1, W2 omit the value and gas used | Public RPC. PublicNode allows use inside an app but not reselling RPC data as a product | Yes | **STRETCH**: ask the RPC provider |
| 15 | WALLET_BALANCE_CHECK | 0.912 | W45 was right | Same RPC condition | Yes | **STRETCH** |
| 16 | LIVE_PORT_CONGESTION | 0.131 | W23 returned Finnish road weather; W24 gave zeros with no source | Digitraffic port calls (CC BY 4.0), Finnish ports only | Yes if filtered at source | **STRETCH**: coverage is narrow |
| 17 | GRID_POWER_PRICE | 0.325 | W27 failed; W28 returned UK carbon factors | ISO price feeds; **no terms verified**, ERCOT refused this client | Yes | **STRETCH**: clear a licence first |
| 18 | TEXT_AUTHENTICITY_CHECK | 0.639 | W33, W34 returned HN ids and RSS | An honest check needs a corpus or a reliable detector; neither found | Unclear | **STRETCH** |
| 19 | URL_SAFE | 0.872 | W41 called Google's phishing **test** page Safe | URLhaus free API is not for commercial use; other lists unverified | Yes | **STRETCH**: find a licensed list |

## Schema warning

TEXT_TO_SPEECH, SPEECH_TO_TEXT, EMBEDDING_GENERATION, SEMANTIC_SIMILARITY, PORT_SCAN_AUDIT and SMART_CONTRACT_AUDIT publish no request or response format. By the Day-0 rule they are **not working Intents**, although the node ranks miners on them. Ask the organisers whether a miner there counts before building.

## Weak but skipped

| Intent | #1 score | Proof | Why skip |
|---|---|---|---|
| VIDEO_VERIFICATION | 0.190 | W56 judged without seeing the file; W57 returned a NASA image note | Frame analysis does not fit 10 ms |
| ASSET_RESERVE_ATTESTATION | 0.825 | W58 gave raw units, no comparison; W59 billed with every field empty | Attestation reports' reuse terms not read; could be added later |
| FINANCIAL_DATA | 0.004 | W3, W4 failed (503) | Market prices need a paid licence; World Bank inflation is IMF-restricted |
| PORT_SCAN_AUDIT | 0.005 | W5 unverified; W6 returned phishing links | Scanning hosts the caller may not own |
| TRAVEL_TRANSIT_LOCK | 0.009 | W7, W8 sent a seat question to aviation weather | Needs airline booking access |
| PACKAGE_STATUS | 0.013 | R1 failed; R2 billed with every field empty | Needs carrier contracts |
| KYC_BIOMETRIC_LIVENESS | 0.018 | W13, W14 require a session id | Biometric data; needs a capture flow |
| SKU_IN_STOCK | 0.131 | W21, W22, R5, R6 all failed | Needs retailer access |
| TWITTER_SEARCH | 0.277 | W25, W26 returned HN ids | No free licensed X data |
| SHIP_RATE_ETA | 0.848 | W37, W38 gave unsourced rates | Needs carrier rate APIs |
| SMART_CONTRACT_AUDIT | 0.865 | W39 timed out; W40 right | No schema, and a correct incumbent exists |
| VESSEL_TELEMETRY_VERIFY | 0.920 | W50 out of coverage, stated honestly | Free AIS covers Finland only; incumbents already use it |
| ONCHAIN_METRIC_VERIFY | 0.915 | W48 failed (503) | 48 miners; same RPC licence condition |
| FACT_CHECK | 0.943 | W54 right | No gap shown |

## Strong incumbents with a narrow gap

| Intent | #1 score | Gap | Note |
|---|---|---|---|
| QUESTION_ANSWERING | 0.998 | P5, P6 got US import fees (MPF, HMF) wrong | A landed-cost calculator would answer these exactly, but routing decides whether it is asked |
| MACRO_ECONOMIC_INDICATOR | 1.000 | P17, P18: CPI requests rejected, only unemployment accepted | The CPI source would be NBS (terms not read), not IMF |

## Slow calls

W23 took 112 s, W5 64 s, W17 63 s, R3 50 s and W16 40 s. A Worker that answers from one upstream call should take a few seconds.
