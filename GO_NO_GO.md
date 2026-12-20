# GO / NO-GO, new plan (2026-12-20)

Deadline **1 January 2027, 23:59 UTC**: 12 days left. One award per track; four awards is the maximum ($850).

**The chance and day figures are judgements, not measurements.** Chance means winning that award if the listed work is done. Facts behind them are in the linked files.

## Awards, ranked by chance ÷ days

| Rank | Candidate | Prize | Chance | Days | Chance ÷ day | Call | Why |
|---|---|---|---|---|---|---|---|
| 1 | **Pool: machine-verified rows.** Code-patch and regression pairs checked by running tests (HumanEvalPack, MIT); CVE pairs from NVD and KEV | 3 × $200 | 35% | 2.5 | 0.14 | **GO** | Counted by distinct accepted items. References reviewers can re-run. No bond, no hosting. Rivals: 8–20 contributors on these Intents |
| 2 | **Miners: 9 distinct working services, up to 15** on one Cloudflare account (table below) | 6 × $250 | 55% | 5 | 0.11 | **GO** | Most awards. Several incumbents return unrelated data. 19 wallets have registered miners since 17 December |
| 3 | **Adapters: new coverage** in 5 or more families with no champion, reusing the pool generator | 3 × $250 | 20% | 4 | 0.05 | **STRETCH** | 23 families never had a registration. Two authors hold 240 of 300 Part 2 registrations. Needs a hosted endpoint |
| 4 | **Security:** one verified finding | 1 × $150 | 8% | 4 | 0.02 | **STRETCH** | Already audited code; a single award. Only with spare days |
| 5 | **Adapters: beat the CODE_PATCH_VERIFY or SECURITY_REVIEW champion** | same adapter award | 8% | 4 | 0.02 | **NO-GO** | CODE_PATCH_VERIFY's champion scored 25/28 in its last tie-break; four challengers are already queued across the two |
| 6 | **New Intents** (TARIFF_DUTY_LOOKUP, LANDED_COST_ESTIMATE) | none | ~0% | 1 | ~0 | **NO-GO** | No registered prefix; awards count existing Intents |

## Miner services, ranked (all count toward the one Miner award)

Build order. Evidence per Intent is in [MINER_GAPS.md](MINER_GAPS.md).

| Order | Service (Intent) | #1 score now | Call |
|---|---|---|---|
| 1 | CONTRACT_OBLIGATION_AUDIT | 0.054 | **GO** |
| 2 | TRAVEL_DISRUPTION (US airports) | 0.058 | **GO** |
| 3 | TEXT_CLASSIFICATION | 0.436 | **GO** |
| 4 | CVE_LOOKUP_CVSS | 0.525 | **GO** |
| 5 | TELEGRAPH_KNOWLEDGE | 0.610 | **GO** |
| 6 | CONTENT_EXTRACTION | 0.915 | **GO** |
| 7 | EMAIL_SECURITY | 0.945 | **GO** |
| 8 | LLM_OUTPUT_EVALUATION | 0.937 | **GO**, low priority |
| 9 | TASK_EXECUTION_QUALITY | 0.901 | **GO**, low priority |
| 10–13 | TEXT_TO_SPEECH, SPEECH_TO_TEXT, EMBEDDING_GENERATION, SEMANTIC_SIMILARITY | 0.017–0.918 | **STRETCH**: these publish no schema; ask if they count |
| 14–15 | ONCHAIN_TX_LOOKUP, WALLET_BALANCE_CHECK | 0.002, 0.912 | **STRETCH**: ask the RPC provider |
| — | Package, PNR, SKU, ship rates, Twitter, KYC, port scan, market data | various | **NO-GO**: needs paid or private data, or is unsafe |

## Day-0 modules, re-judged

| Module | Old call | New call | Reason |
|---|---|---|---|
| duty | PIVOT | **NO-GO** as a new Intent | No prefix for tariffs |
| landed | PIVOT | **NO-GO** as a new Intent | Same. Incumbents on QUESTION_ANSWERING got MPF/HMF wrong, so it makes a good demo request |
| units | NO-GO | NO-GO | Both QA incumbents answered correctly |
| symbolic | NO-GO | NO-GO | The incumbent that answered was correct |
| stats | NO-GO | NO-GO | No matching Intent |
| macro-africa | NO-GO | NO-GO | IMF data needs written permission |
| trace | NO-GO | NO-GO | TASK_EXECUTION_QUALITY has a 29/30 champion |
| yo-translate | NO-GO for now | NO-GO | No model licence checked |
| adapter-QA | NO-GO | NO-GO | QUESTION_ANSWERING has a 27/30 champion |
| adapter-regression | PIVOT | **NO-GO** | REGRESSION_VERIFY champion at 21/22 |
| pool | GO | **GO** (rank 1) | Still the best ratio, but not for the old reason |
| security | PIVOT | **STRETCH** | One $150 award |

## What changed since Day-0

- **The pool "unlock" opening does not exist.** All 136 Intents already have at least 3 contributors; the earlier zero counts queried family names ([POOL.md](POOL.md)).
- **CODE_PATCH_VERIFY is no longer the best opening:** the champion has improved and the queue is busy ([ADAPTERS.md](ADAPTERS.md)).
- **Judging counts volume** of distinct qualified units, so breadth beats one strong module ([RULES.md](RULES.md)).

## Needed from you before building

- A **public** GitHub repo (required for Miner and Adapter entries).
- Contact name, email and Discord username for the entry form.
- An Anjoman account that has signed in once with your wallet.
