# GO / NO-GO — PROVISIONAL (2026-12-20)

**The paid trap probes have not run**, so no row has answer-level proof of an incumbent failing. Weaknesses below come from free data only: schemas, the epoch 234 ranking, champion promotion results and evaluation-pool counts. Verdicts may change after the probes.

"Champion 21/22" means the live adapter ordered 21 of 22 hidden pairs correctly when promoted. A challenger must win at least 2 more pairs than the champion on a new hidden sample.

| Module | Target Intent | Schema fit | Incumbent weakness found (free data only) | Licence | Verdict | Reason |
|---|---|---|---|---|---|---|
| duty | none (no tariff or duty Intent) | No | Gap, not a weakness: nothing scores duty answers. Probe pending | USITC OK, GOV.UK OK | **PIVOT** | No Intent to rank in; needs a new Intent proposal ($1 bond, approval) or a generic Intent |
| landed | none | No | Same. Probe pending | USITC OK, GOV.UK OK; MPF/HMF source to confirm | **PIVOT** | Same as duty; ship the two as one |
| units | none | No | Probe pending | Pint OK; CODATA values OK | **NO-GO** | No Intent; keep it as an internal check |
| symbolic | none | No | Probe pending | SymPy, mpmath OK | **NO-GO** | No Intent to earn from |
| stats | nearest: SENSOR_TELEMETRY_VERIFY_GENERAL | No (takes a sensor and metric name, not data arrays) | None: #1 scores 0.9999 and already computes sample statistics | SciPy, statsmodels, scikit-learn OK | **NO-GO** | No statistics Intent; the closest one is held |
| macro-africa | MACRO_ECONOMIC_INDICATOR_GENERAL | Partial (`indicator` allows only "unemployment rate"; no field for period, source or projection) | None visible: top three 0.9999, 0.9999, 0.9995. CPI probe pending | **IMF NOT OK**; WDI OK except IMF-sourced CPI; NBS unchecked | **NO-GO** | Saturated ranking, CPI outside the schema, IMF needs written permission |
| trace (assumed: execution-trace grading) | TASK_EXECUTION_QUALITY_GENERAL | Yes (`task`, `result` → `verdict`, `score`) | #2 is at 0.648, #3 at 0.625; champion 29/30 | no source chosen | **NO-GO** | The brief does not define "trace"; as an adapter, a 29/30 champion leaves almost no room |
| yo-translate | LANGUAGE_TRANSLATION_GENERAL | Yes (`text`, `target_language` → `translation`) | Only two miners score above 0.03 (0.983, 0.875); Yoruba quality untested and not in the probe list | translation model not chosen | **NO-GO (for now)** | Two strong incumbents and no evidence of a Yoruba failure |
| adapter-QA | QUESTION_ANSWERING_GENERAL | No (null schema, lifecycle "registered"): **NOT A WORKING INTENT** | #1 ranks only 0.703; champion 27/30 | your own training data | **NO-GO** | Intent is not active, and against a 27/30 champion a challenger would need about 29/30 |
| adapter-regression | REGRESSION_VERIFY_GENERAL | Yes (`change` → `regression_found`, `verdict`) | Champion 21/22 (foundation 16/22) | your own training data | **PIVOT** | Hard to beat by 2. CODE_PATCH_VERIFY's champion is 18/26, no better than the foundation |
| pool | evaluation pool, judgment families | Yes (JSONL rows) | CONTENT_EXTRACTION, FACT_CHECK, REGRESSION_VERIFY, CODE_PATCH_VERIFY, SENSOR_TELEMETRY_VERIFY and LANGUAGE_TRANSLATION have **0 contributors** | your own rows | **GO** | No fee or bond; evaluation material gets a 25% evaluator share. Rows count only once an Intent has 3 contributors |
| security | SECURITY_REVIEW_GENERAL (assumed) | Yes (`target` → `verdict`, `issues`) | As a miner: none (top 0.997 of 40). Adapter champion is only 20/28 | not chosen | **PIVOT** | Crowded for a miner; an adapter has more room |

## Best opening seen so far

An evaluator adapter for **CODE_PATCH_VERIFY**: its champion (registration 1557) got 18 of 26, the same as the foundation model with no adapter. Bond is $0.10 in test USDC. It was not one of your module names, and its pool has 0 contributors.

## Open before this is final

1. Run the paid probes (needs a wallet you set up).
2. Confirm what "trace" and "security" mean.
