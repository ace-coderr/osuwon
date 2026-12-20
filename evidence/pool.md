# Evaluation pool submission (2026-12-20)

Submitter: `0xCf2c5ecc9EDDA7215B1a527Ee13558cEa55B71EE` (the MCP wallet, signed locally on Sepolia, chain id 11155111; the key is read at run time and never stored in the repository). No fee or bond for uploads.

Uploaded 21:00–21:01 UTC in epoch 237 with `tools/pool/submit.mjs`, batches of 20, one batch per call and a status check after each. Every batch returned `received = accepted`, with 0 duplicates, 0 rejected and no errors. The upload log is `evidence/pool-submissions.jsonl` (body hash, HTTP status and node reply per batch).

## Result at upload time

State of the 145 rows right after the last batch (`node tools/pool/report.mjs --md`, queried 2026-12-20T21:02Z):

| Intent | Submitted | Eligible | Waiting (state) | Rejected (reason) |
|---|---|---|---|---|
| `CVE_LOOKUP_CVSS` | 47 | 0 | 47 admitted | 0 |
| `CODE_PATCH_VERIFY_GENERAL` | 18 | 0 | 18 admitted | 0 |
| `REGRESSION_VERIFY_GENERAL` | 14 | 0 | 14 admitted | 0 |
| `CODE_REVIEW_GENERAL` | 12 | 0 | 12 admitted | 0 |
| `CONTRACT_OBLIGATION_AUDIT_GENERAL` | 20 | 0 | 20 admitted | 0 |
| `CONTENT_EXTRACTION_GENERAL` | 18 | 0 | 18 admitted | 0 |
| `TEXT_CLASSIFICATION_GENERAL` | 16 | 0 | 16 admitted | 0 |
| **Total** | **145** | **0** | **145 admitted** | **0** |

`admitted` means the rows passed every check (quality rules `evalpool-quality-v2`, near-duplicate and material checks). A row becomes `eligible` when the pool is frozen at the next epoch rollover; rows sent in epoch 237 are used from epoch 238. Re-run `node tools/pool/report.mjs --md` after the rollover for the eligible column.

## Verify it yourself

- Our rows: `https://devnode.telegraphprotocol.com/api/evalpool/submissions/mine?submitter=0xCf2c5ecc9EDDA7215B1a527Ee13558cEa55B71EE&intent_id=<INTENT>`
- The pool per Intent: `https://devnode.telegraphprotocol.com/api/evalpool/status?intent_id=<INTENT>` (counts by state, `eligible_submitters`, `active_snapshot`)

## How the truths were checked (provenance)

| Intent | Provenance label | Check |
|---|---|---|
| `CVE_LOOKUP_CVSS` | `public_record` with the NVD record URL | NVD API 2.0 snapshot and CISA KEV catalogue 2026.12.18, both fetched 2026-12-20 (`pool/CVE_LOOKUP_CVSS/nvd-snapshot.json`); every score, severity and date is read from the snapshot |
| `CODE_PATCH_VERIFY_GENERAL`, `REGRESSION_VERIFY_GENERAL`, `CODE_REVIEW_GENERAL` | `executed_code` | both versions run (Python 3.13 `-I`, Node 24); the build stops if a real output differs from the case file (`tools/pool/build_code.py`) |
| `CONTRACT_OBLIGATION_AUDIT_GENERAL`, `CONTENT_EXTRACTION_GENERAL`, `TEXT_CLASSIFICATION_GENERAL` | `self_written` | original text; figures, extracted values and deciding phrases are script-checked against the text (`tools/pool/build_text.py`) |

Row quality gates before upload (`tools/pool/stats.py`, `validate.py`): highest prompt trigram-Jaccard 0.32 inside an Intent and 0.23 across Intents (limit 0.33); chosen longer than rejected in 50–60% of rows per Intent; 0 rule violations.

## Audit: 20% re-checked by hand (29 of 145 rows)

Sample drawn with a fixed seed (`pool/audit-sample.json`). Result: **29 of 29 correct, 0 fixes needed.**

- CVE (9 rows: CVE-2014-0160, 2018-7600, 2019-0708, 2019-11510, 2021-45046, 2022-1388, 2023-22515, 2023-34362, 2023-5217): NVD fetched again from scratch; every NVD-own score, the quoted v2 scores and every KEV date match the rows.
- Code (9 rows: patch-mutable-default, patch-clamp, patch-join-path, patch-safe-divide, rev-default-list, rev-clamp-ok, reg-normalize-email, reg-format-price, reg-sum-reduce): the functions re-typed and re-run in fresh interpreters outside the build tools; the outputs quoted in the rows are the real ones.
- Text (11 rows: ext-address-missing-zip, ext-medication, ext-quoted-price, ext-percent-vs-amount, con-two-instalments, con-no-subcontract, con-retention, con-escalation-arbitration, cls-language-none-offered, cls-injection, cls-none-nonsense): read against the source text; each truth is stated by the text and each rejected answer is wrong for the reason the case gives.

Caveat: NVD can re-score a CVE later, so the CVE truths are right as of 2026-12-20.
