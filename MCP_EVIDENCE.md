# MCP evidence — Day-0 census

- Package: `@telegraphprotocol/telegraph-protocol-mcp` **2.4.3** (latest on npm, modified 2026-12-18)
- Node: `https://devnode.telegraphprotocol.com` (Sepolia testnet)
- Captured: 2026-12-20T13:31:56.137Z to 2026-12-20T13:32:24.658Z, ranking epoch **234**
- Connection: registered in Claude Code at local scope (`claude mcp list` reports Connected). No key or wallet configured.
- The census calls were made by a small stdio MCP client against the same 2.4.3 server.
- **Paid trap probes: NOT RUN.** They need a wallet or API key that only the project owner should set up. Nothing has been paid.

## 1. Paid probes

| Tool | Input | Output | Cost | receipt_hash | signal_hash | Epoch | Verdict |
|---|---|---|---|---|---|---|---|
| `telegraph_ask` | `{"question": "Convert 3.5 kWh to MJ."}` | Asking needs an Anjoman account. Ask the user to create an API key at https://anjoman.ai/dashboard/api-keys, set it as TELEGRAPH_API_KEY in … | $0 | none | none | 235 | Refused: no wallet. Confirms paid tools are locked. |
| `telegraph_account` | `{}` | Paying needs a Telegraph wallet, and this server has none yet. Ask the user to run `npx -y @telegraphprotocol/telegraph-protocol-mcp setup` … | $0 | none | none | - | Refused: no wallet. Confirms paid tools are locked. |

Planned, not yet run (21 calls, expected about $0.21, capped below $1): routed `telegraph_ask` plus `telegraph_ask_miner` on #1 and #2 for duty (HTS 8471.30.01 / UK 8471300000), landed cost, kWh→MJ, the kW·h dimension trap, ∫x²eˣ dx, Nigeria CPI, and regression leakage.

### Ground truth for grading the probes

| Probe | Expected answer | Source |
|---|---|---|
| Duty | US MFN (general) rate: Free. UK third-country duty: 0.00% | HTS REST search and GOV.UK commodity 8471300000, both called 2026-12-20 |
| Landed cost | MPF 0.3464% × $10,000 = $34.64 (FY2027 min $34.58, max $670.86); HMF 0.125% = $12.50; duty $0; total $10,897.14 before any origin-specific extra duties (origin is not stated) | MPF: https://www.nnrglobal.com/insight/mpf-increases-on-oct-1-2026/ (secondary source). HMF rate from background knowledge, not re-verified |
| Units | 3.5 kWh = 12.6 MJ. 25 kW·h is energy (90 MJ), not power | arithmetic |
| Integral | eˣ(x² − 2x + 2) + C | arithmetic |
| Nigeria CPI | 13.92% y/y for November 2026 (NBS headline). IMF DataMapper 2026 = 15.6 is an annual projection, not an actual | https://nairametrics.com/2026/12/15/nigerias-headline-inflation-eases-to-13-92-in-november-2026/ (headline seen in search results; NBS site did not resolve) |
| Leakage | Scaling before the split leaks test statistics into training; fit the scaler on the training split only | standard practice |

## 2. Intents (from `telegraph_intent`, free)

### QUESTION_ANSWERING_GENERAL

- Scoring class: **judgment** · lifecycle: **registered** · miners: 19
- Input params: **null schema**
- Answer fields: **null schema**
- **NOT A WORKING INTENT** by the census rule: HTTP 200 with `request` and `response` null. Node's reasons: output schema: it has no response format, its own or its family's; input schema: no response format declares inputs, its own or its family's. It still has miners, a ranking and a champion, and takes a plain question.

### CONTENT_EXTRACTION_GENERAL

- Scoring class: **judgment** · lifecycle: **active** · miners: 24
- Input params: `content`:string (required), `fields`:string (required)
- Answer fields: `title`:string, `content`:string, `url`:string, `entities`:list, `brief`:string

### FACT_CHECK_GENERAL

- Scoring class: **judgment** · lifecycle: **active** · miners: 24
- Input params: `claim`:string (required)
- Answer fields: `claim`:string, `verdict`:enum ['True', 'Mostly True', 'Mixed', 'Misleading', 'Mostly False', 'False', 'Unverified'], `reasoning`:string, `sources`:list

### CURRENCY_EXCHANGE_CONVERT

- Scoring class: **deterministic** · lifecycle: **active** · miners: 32
- Input params: `from_currency`:string (required), `to_currency`:string (required), `amount`:number
- Answer fields: `converted_amount`:number [{key}]

### TASK_EXECUTION_QUALITY_GENERAL

- Scoring class: **judgment** · lifecycle: **active** · miners: 16
- Input params: `task`:string (required), `result`:string (required)
- Answer fields: `verdict`:enum ['satisfies', 'partially_satisfies', 'fails'], `reason`:string, `score`:number [score (0-10)]

### REGRESSION_VERIFY_GENERAL

- Scoring class: **judgment** · lifecycle: **active** · miners: 22
- Input params: `change`:string (required)
- Answer fields: `regression_found`:bool, `verdict`:enum ['pass', 'fail', 'inconclusive'], `failing_tests`:list, `summary`:string

### MACRO_ECONOMIC_INDICATOR_GENERAL

- Scoring class: **judgment** · lifecycle: **active** · miners: 34
- Input params: `indicator`:enum (required) allowed=['unemployment rate'], `country`:string (required), `year`:integer
- Answer fields: `rate_pct`:number [percent]

### CODE_PATCH_VERIFY_GENERAL

- Scoring class: **judgment** · lifecycle: **active** · miners: 28
- Input params: `patch`:string (required)
- Answer fields: `conclusion`:enum ['success', 'failure', 'cancelled', 'skipped', 'neutral', 'timed_out', 'pending'], `passed`:bool, `commit`:string, `pipeline`:string

### SENSOR_TELEMETRY_VERIFY_GENERAL

- Scoring class: **judgment** · lifecycle: **active** · miners: 25
- Input params: `sensor`:string (required), `metric`:string (required)
- Answer fields: `sensor`:string, `metric`:string, `value`:number [the sensor's unit], `unit`:string, `observed_at`:datetime

### LANGUAGE_TRANSLATION_GENERAL

- Scoring class: **judgment** · lifecycle: **active** · miners: 28
- Input params: `text`:string (required), `target_language`:string (required)
- Answer fields: `translation`:string, `target_language`:string, `source_language`:string, `brief`:string

## 3. Miners and champions

Scores are the epoch 234 ranking. Champion = the active evaluator adapter or module from `GET /api/wasm`; pairs are from its promotion round, not a live re-test. Deterministic Intents take no new adapter.

| Intent | Miners | #1 (id, score) | #2 (id, score) | #3 (id, score) | Champion (reg id, author) | Champion result |
|---|---|---|---|---|---|---|
| QUESTION_ANSWERING_GENERAL | 19 | sentinel-risk-oracle (6229, 0.7031) | txlens (6121, 0.5785) | a1-preflight (6255, 0.4141) | 1286, `0xb3fb14…` | yes, holds family; 27 of 30 pairs, beating the foundation (its own score, no adapter) at 24 of 30 |
| CONTENT_EXTRACTION_GENERAL | 24 | praman-compliance-miner (6314, 0.6164) | cext-hn-show (3078, 0.5975) | cext-hn-ask (3077, 0.5636) | 889, `0x8b2247…` | yes, holds family; 22 of 22 pairs, beating the foundation (its own score, no adapter) at 18 of 22 |
| FACT_CHECK_GENERAL | 24 | pubmed-fact-check (6368, 0.9426) | livecert (6347, 0.9358) | wikipedia-fact-check (6367, 0.9337) | 1114, `0xb3fb14…` | yes, holds family; 26 of 30 pairs, beating the foundation (its own score, no adapter) at 23 of 30 |
| CURRENCY_EXCHANGE_CONVERT | 32 | 0-finwire-currency-exchange (6279, 1) | a1-preflight (6255, 1) | bc-s2p2-fx-frankfurter (6597, 1) | 147, `0xb3fb14…` | yes, holds family; deterministic comparator, eval_score 1 |
| TASK_EXECUTION_QUALITY_GENERAL | 16 | assistwire-task-execution-quality (4425, 0.8566) | task-so-tags (4016, 0.6481) | task-zenodo (4017, 0.6251) | 943, `0x8b2247…` | yes, holds family; 29 of 30 pairs, beating the foundation (its own score, no adapter) at 25 of 30 |
| REGRESSION_VERIFY_GENERAL | 22 | a1-preflight (6255, 0.9916) | codewire-regression-verify (6050, 0.9774) | txlens (6121, 0.622) | 1429, `0x8b2247…` | yes, holds family; 21 of 22 pairs, beating the foundation (its own score, no adapter) at 16 of 22 |
| MACRO_ECONOMIC_INDICATOR_GENERAL | 34 | docket (6427, 0.9999) | txlens (6121, 0.9999) | truvian-macro (6480, 0.9995) | 1585, `0x8b2247…` | yes, holds family; 29 of 30 pairs, beating the foundation (its own score, no adapter) at 26 of 30 |
| CODE_PATCH_VERIFY_GENERAL | 28 | txlens (6121, 1) | praman-compliance-miner (6314, 1) | a1-preflight (6255, 0.9999) | 1557, `0x8b2247…` | yes, holds family; 18 of 26 pairs, beating the foundation (its own score, no adapter) at 18 of 26 |
| SENSOR_TELEMETRY_VERIFY_GENERAL | 25 | telemetry-anomaly-verifier (6539, 0.9999) | verireceipt (6220, 0.2031) | sens-quake (3876, 0.0026) | 1034, `0x8b2247…` | yes, holds family; 26 of 30 pairs, beating the foundation (its own score, no adapter) at 18 of 30 |
| LANGUAGE_TRANSLATION_GENERAL | 28 | livecert (6347, 0.983) | referenceforge-numeric (6361, 0.8746) | truvian-seed-translate (6267, 0.0201) | 1636, `0xb3fb14…` | yes, holds family; 28 of 30 pairs, beating the foundation (its own score, no adapter) at 26 of 30 |

## 4. Searches for tariff, duty, landed-cost, unit, symbolic and statistics Intents

The full list has 136 Intents. None is for tariffs, duty, landed cost, unit conversion, symbolic maths or statistics.

| Search | Result |
|---|---|
| tariff | No intent matches "tariff". Try other words, or call without search. |
| duty customs import | SHIPMENT_DELAY_RISK_GENERAL |
| landed cost | MINING_HASHPRICE_VERIFY_GENERAL, CARRIER_SERVICEABILITY_GENERAL, RETURN_POLICY_VERIFY_GENERAL, SKU_IN_STOCK_GENERAL, PACKAGE_STATUS_GENERAL |
| unit conversion measurement | FX_NOW_SEK, FX_NOW_CAD, FX_NOW_EUR, MINING_HASHPRICE_VERIFY_GENERAL, VALIDATOR_PERFORMANCE_VERIFY_GENERAL, SKU_IN_STOCK_GENERAL, WAREHOUSE_INVENTORY_GENERAL, PRODUCT_AUTHENTICITY_GENERAL |
| dimension physical quantity | CARRIER_SERVICEABILITY_GENERAL, EMBEDDING_GENERATION_GENERAL, SKU_IN_STOCK_GENERAL |
| symbolic math algebra | SEMANTIC_SIMILARITY_GENERAL |
| integral calculus equation | No intent matches "integral calculus equation". Try other words, or call without search. |
| statistics statistical test | CODE_PATCH_VERIFY_GENERAL, FINANCIAL_DATA_GENERAL, REGRESSION_VERIFY_GENERAL, CODE_REVIEW_GENERAL |
| math calculation | SEMANTIC_SIMILARITY_GENERAL |
| HS code classification trade | CODE_PATCH_VERIFY_GENERAL, TEXT_CLASSIFICATION_GENERAL, CODE_REVIEW_GENERAL, CODE_GENERATION_GENERAL, LIQUIDITY_DEPTH_VERIFY_GENERAL, OPTIMAL_EXECUTION_ROUTE_GENERAL, SECURITY_REVIEW_GENERAL, SENTIMENT_ANALYSIS_GENERAL |

### Trap: unknown names return HTTP 200

`GET /engine/v1/intents/<name>` returned **HTTP 200, class null, 0 miners, request null, response null** for every guess below, including a made-up control. All are **NOT A WORKING INTENT**:

`TARIFF_CLASSIFICATION_GENERAL`, `TARIFF_LOOKUP_GENERAL`, `IMPORT_DUTY_CALCULATION_GENERAL`, `LANDED_COST_GENERAL`, `LANDED_COST_CALCULATION_GENERAL`, `UNIT_CONVERSION_GENERAL`, `UNIT_CONVERT_GENERAL`, `SYMBOLIC_MATH_GENERAL`, `MATH_SOLVE_GENERAL`, `STATISTICAL_ANALYSIS_GENERAL`, `ZZZ_NOT_A_REAL_INTENT_GENERAL` (control)

## 5. Call log (free calls)

Cost $0 for every row. Free calls return no receipt_hash or signal_hash.

| # | Time (UTC) | Tool | Input | ms | Output | Epoch | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | 13:31:56 | `telegraph_find_intents` | `{}` | 2950 (slow) | 136 intents | - | ok |
| 2 | 13:31:59 | `telegraph_find_intents` | `{"search": "tariff", "limit": 8}` | 7 | No intent matches "tariff". Try other words, or call without search. | - | no relevant Intent |
| 3 | 13:31:59 | `telegraph_find_intents` | `{"search": "duty customs import", "limit": 8}` | 6 | 1 matches | - | no relevant Intent |
| 4 | 13:31:59 | `telegraph_find_intents` | `{"search": "landed cost", "limit": 8}` | 4 | 5 matches | - | no relevant Intent |
| 5 | 13:31:59 | `telegraph_find_intents` | `{"search": "unit conversion measurement", "limit": 8}` | 5 | 8 matches | - | no relevant Intent |
| 6 | 13:31:59 | `telegraph_find_intents` | `{"search": "dimension physical quantity", "limit": 8}` | 6 | 3 matches | - | no relevant Intent |
| 7 | 13:31:59 | `telegraph_find_intents` | `{"search": "symbolic math algebra", "limit": 8}` | 6 | 1 matches | - | no relevant Intent |
| 8 | 13:31:59 | `telegraph_find_intents` | `{"search": "integral calculus equation", "limit": 8}` | 6 | No intent matches "integral calculus equation". Try other words, or call without search. | - | no relevant Intent |
| 9 | 13:31:59 | `telegraph_find_intents` | `{"search": "statistics statistical test", "limit": 8}` | 7 | 4 matches | - | no relevant Intent |
| 10 | 13:31:59 | `telegraph_find_intents` | `{"search": "math calculation", "limit": 8}` | 6 | 1 matches | - | no relevant Intent |
| 11 | 13:31:59 | `telegraph_find_intents` | `{"search": "HS code classification trade", "limit": 8}` | 6 | 8 matches | - | no relevant Intent |
| 12 | 13:31:59 | `telegraph_intent` | `{"intent": "QUESTION_ANSWERING_GENERAL"}` | 1256 | judgment, 19 miners, 0 params, 0 fields | - | null schema |
| 13 | 13:32:00 | `telegraph_find_miners` | `{"intent": "QUESTION_ANSWERING_GENERAL", "limit": 100}` | 1592 | 19 miners | - | ok |
| 14 | 13:32:02 | `telegraph_ranking` | `{"intent": "QUESTION_ANSWERING_GENERAL", "limit": 10}` | 402 | sentinel-risk-oracle 0.7031, txlens 0.5785, a1-preflight 0.4141 | 234 | ok |
| 15 | 13:32:02 | `telegraph_intent` | `{"intent": "CONTENT_EXTRACTION_GENERAL"}` | 425 | judgment, 24 miners, 2 params, 5 fields | - | ok |
| 16 | 13:32:02 | `telegraph_find_miners` | `{"intent": "CONTENT_EXTRACTION_GENERAL", "limit": 100}` | 1621 | 24 miners | - | ok |
| 17 | 13:32:04 | `telegraph_ranking` | `{"intent": "CONTENT_EXTRACTION_GENERAL", "limit": 10}` | 422 | praman-compliance-miner 0.6164, cext-hn-show 0.5975, cext-hn-ask 0.5636 | 234 | ok |
| 18 | 13:32:04 | `telegraph_intent` | `{"intent": "FACT_CHECK_GENERAL"}` | 471 | judgment, 24 miners, 1 params, 4 fields | - | ok |
| 19 | 13:32:05 | `telegraph_find_miners` | `{"intent": "FACT_CHECK_GENERAL", "limit": 100}` | 1445 | 24 miners | - | ok |
| 20 | 13:32:06 | `telegraph_ranking` | `{"intent": "FACT_CHECK_GENERAL", "limit": 10}` | 410 | pubmed-fact-check 0.9426, livecert 0.9358, wikipedia-fact-check 0.9337 | 234 | ok |
| 21 | 13:32:07 | `telegraph_intent` | `{"intent": "CURRENCY_EXCHANGE_CONVERT"}` | 464 | deterministic, 32 miners, 3 params, 1 fields | - | ok |
| 22 | 13:32:07 | `telegraph_find_miners` | `{"intent": "CURRENCY_EXCHANGE_CONVERT", "limit": 100}` | 2005 | 32 miners | - | ok |
| 23 | 13:32:09 | `telegraph_ranking` | `{"intent": "CURRENCY_EXCHANGE_CONVERT", "limit": 10}` | 420 | 0-finwire-currency-exchange 1, a1-preflight 1, bc-s2p2-fx-frankfurter 1 | 234 | ok |
| 24 | 13:32:10 | `telegraph_intent` | `{"intent": "TASK_EXECUTION_QUALITY_GENERAL"}` | 425 | judgment, 16 miners, 2 params, 3 fields | - | ok |
| 25 | 13:32:10 | `telegraph_find_miners` | `{"intent": "TASK_EXECUTION_QUALITY_GENERAL", "limit": 100}` | 1330 | 16 miners | - | ok |
| 26 | 13:32:11 | `telegraph_ranking` | `{"intent": "TASK_EXECUTION_QUALITY_GENERAL", "limit": 10}` | 426 | assistwire-task-execution-quality 0.8566, task-so-tags 0.6481, task-zenodo 0.6251 | 234 | ok |
| 27 | 13:32:12 | `telegraph_intent` | `{"intent": "REGRESSION_VERIFY_GENERAL"}` | 471 | judgment, 22 miners, 1 params, 4 fields | - | ok |
| 28 | 13:32:12 | `telegraph_find_miners` | `{"intent": "REGRESSION_VERIFY_GENERAL", "limit": 100}` | 1647 | 22 miners | - | ok |
| 29 | 13:32:14 | `telegraph_ranking` | `{"intent": "REGRESSION_VERIFY_GENERAL", "limit": 10}` | 456 | a1-preflight 0.9916, codewire-regression-verify 0.9774, txlens 0.622 | 234 | ok |
| 30 | 13:32:14 | `telegraph_intent` | `{"intent": "MACRO_ECONOMIC_INDICATOR_GENERAL"}` | 501 | judgment, 34 miners, 3 params, 1 fields | - | ok |
| 31 | 13:32:15 | `telegraph_find_miners` | `{"intent": "MACRO_ECONOMIC_INDICATOR_GENERAL", "limit": 100}` | 1995 | 34 miners | - | ok |
| 32 | 13:32:17 | `telegraph_ranking` | `{"intent": "MACRO_ECONOMIC_INDICATOR_GENERAL", "limit": 10}` | 486 | docket 0.9999, txlens 0.9999, truvian-macro 0.9995 | 234 | ok |
| 33 | 13:32:17 | `telegraph_intent` | `{"intent": "CODE_PATCH_VERIFY_GENERAL"}` | 553 | judgment, 28 miners, 1 params, 4 fields | - | ok |
| 34 | 13:32:18 | `telegraph_find_miners` | `{"intent": "CODE_PATCH_VERIFY_GENERAL", "limit": 100}` | 1745 | 28 miners | - | ok |
| 35 | 13:32:20 | `telegraph_ranking` | `{"intent": "CODE_PATCH_VERIFY_GENERAL", "limit": 10}` | 433 | txlens 1, praman-compliance-miner 1, a1-preflight 0.9999 | 234 | ok |
| 36 | 13:32:20 | `telegraph_intent` | `{"intent": "SENSOR_TELEMETRY_VERIFY_GENERAL"}` | 420 | judgment, 25 miners, 2 params, 5 fields | - | ok |
| 37 | 13:32:21 | `telegraph_find_miners` | `{"intent": "SENSOR_TELEMETRY_VERIFY_GENERAL", "limit": 100}` | 1009 | 25 miners | - | ok |
| 38 | 13:32:22 | `telegraph_ranking` | `{"intent": "SENSOR_TELEMETRY_VERIFY_GENERAL", "limit": 10}` | 425 | telemetry-anomaly-verifier 0.9999, verireceipt 0.2031, sens-quake 0.0026 | 234 | ok |
| 39 | 13:32:22 | `telegraph_intent` | `{"intent": "LANGUAGE_TRANSLATION_GENERAL"}` | 464 | judgment, 28 miners, 2 params, 4 fields | - | ok |
| 40 | 13:32:23 | `telegraph_find_miners` | `{"intent": "LANGUAGE_TRANSLATION_GENERAL", "limit": 100}` | 1574 | 28 miners | - | ok |
| 41 | 13:32:24 | `telegraph_ranking` | `{"intent": "LANGUAGE_TRANSLATION_GENERAL", "limit": 10}` | 616 | livecert 0.983, referenceforge-numeric 0.8746, truvian-seed-translate 0.0201 | 234 | ok |

### Direct read-only HTTP calls to the node

- `GET /engine/v1/intents/{name}`: full schemas, lifecycle and evaluator for the ten Intents above, plus the unknown-name test.
- `GET /api/wasm`: champion per family (1,789 registrations).
- `GET /api/miners`: 2,390 entries, used for the name check.
- `GET /api/evalpool/status?intent_id={family}`: contributor counts used in GO_NO_GO.md.
- `GET /leaderboard/miners?intent=…`: at 13:44 UTC, just after the epoch rolled to 235, rankings came back empty for QUESTION_ANSWERING, MACRO_ECONOMIC_INDICATOR and CODE_REVIEW.
