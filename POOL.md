# Evaluation pool deep-dive (2026-12-20, epoch 234–235)

Sources: [Contribute Evaluation Data](https://anjoman.ai/docs/scoring/contribute-evaluation-data) and the devnode status endpoint. Nothing was uploaded.

## Correction: there are no families left to unlock

The Day-0 census said six families (CONTENT_EXTRACTION, FACT_CHECK, REGRESSION_VERIFY, CODE_PATCH_VERIFY, SENSOR_TELEMETRY_VERIFY, LANGUAGE_TRANSLATION) had **0 contributors**. **That was wrong.** It queried the family name. Rows are filed under the Intent name, and every one of these already has well over the 3 contributors needed:

| Intent | Contributors (eligible) | Eligible rows | Held / rejected |
|---|---|---|---|
| `CONTENT_EXTRACTION_GENERAL` | 9 | 379 | 155 quarantine, 91 superseded |
| `FACT_CHECK_GENERAL` | 18 | 1,137 | 6 rejected |
| `REGRESSION_VERIFY_GENERAL` | 8 | 287 | 321 quarantine, 1 rejected |
| `CODE_PATCH_VERIFY_GENERAL` | 11 | 664 | none |
| `SENSOR_TELEMETRY_VERIFY_GENERAL` | 9 | 584 | 297 quarantine, 1 rejected |
| `LANGUAGE_TRANSLATION_GENERAL` | 10 | 913 | none |

Across **all 136 Intents**: each has at least 3 eligible contributors; median 274.5 eligible rows; about 59,800 eligible rows in total. All 12 deterministic and hybrid Intents also have truth sources from at least 3 contributors.

Thinnest pools (eligible rows, contributors): SSL_VERIFICATION_CERT 25/8, KYC_BIOMETRIC_LIVENESS 26/3, FX_NOW_SEK 31/14, STOCK_PRICE_US_EQUITY 31/6, MEDIA_AUTHENTICITY_CHECK 32/3, WEATHER_CHECK_TEMPERATURE 32/14, FX_NOW_CAD 35/15, FX_NOW_EUR 37/21, DEEPFAKE_DETECTION 41/4, VIDEO_VERIFICATION 42/4.

## Row format

JSON Lines, one Intent per upload.

```json
{"prompt":"...","truth":"reference answer","chosen":"better answer","rejected":"worse answer","label_kind":"preference_pair","provenance":{"source_kind":"human","source_url":"https://..."}}
```

| Field | Rule |
|---|---|
| `prompt` | required, 16–16,000 characters (judge reads the first 400) |
| `truth` | required for `preference_pair`, 8–32,000 characters (judge reads the first 700) |
| `chosen`, `rejected` | required for `preference_pair`; must differ; `rejected` must differ from `truth` |
| `label_kind` | `preference_pair` (default), `ground_truth`, `graded_exemplar`; truth sources use `truth_source` |
| `provenance` | `verified` if signed, `attested` with an http(s) source URL, always `unverified` for LLM or synthetic rows |

## Submission flow

1. Sign, with EIP-191, these five lines joined by `\n`, no trailing newline:
   `Telegraph eval-pool submission v1` / `intent_id: <INTENT>` / `body_sha256: <hex of the exact body>` / `nonce: <8–128 chars, single use>` / `chain_id: 11155111`
2. `POST https://devnode.telegraphprotocol.com/api/evalpool/submissions?intent_id=<INTENT>&submitter=<address>` with headers `X-Evalpool-Signature` and `X-Evalpool-Nonce`, raw JSONL body.
3. Rows start in `quarantine`, are checked right after upload and at each epoch, become `admitted`, then `eligible` when frozen. Rows sent in epoch N are used from epoch N+1.

No fee and no bond for uploading. (The earlier note about a $1 contributor bond is an on-chain parameter; the upload docs ask for none.)

## Near-duplicate and limit rules

- A prompt **85% or more similar** to one already in the pool is rejected (`near_duplicate`).
- Prompts are normalised (NFC, whitespace collapsed); the same normalised prompt is one question, first upload keeps it.
- 32 MB per body; 64 KiB per row; 5,000 rows or 32 MiB per contributor per Intent per UTC day.
- After 200 rows in an Intent, one contributor may hold at most half.
- Material check: a model reads each question; incomplete ones are held for review, unrelated ones rejected `off_intent`.
- SECURITY_REVIEW shows the risk: under the family name it has 304 rows rejected `near_duplicate` and 83 superseded.

## Checking admitted rows

```bash
curl -s "https://devnode.telegraphprotocol.com/api/evalpool/status?intent_id=CODE_REVIEW_GENERAL"
curl -s "https://devnode.telegraphprotocol.com/api/evalpool/submissions/mine?submitter=0xYourAddress&intent_id=CODE_REVIEW_GENERAL"
```

Status gives counts by state, `eligible_submitters`, `min_submitters` (3) and the active snapshot. `mine` gives each of your rows with its state and `reason_code` (no row content). `limit` up to 5,000, `offset` pages.

## What this means for the award

The judges count **distinct accepted items**, after removing paraphrases, superficial and leaked ones. Unlocking is not available, so this is a volume race with a quality bar (≥28/40 on validity), 3 awards of $200. Good material here means hand-checkable references from licensed public sources, with `source_url` set so rows are at least `attested`. How much each competitor has submitted is not public: status shows counts per Intent, not per person.
