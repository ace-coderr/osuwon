# Adapter deep-dive: CODE_PATCH_VERIFY and SECURITY_REVIEW (2026-12-20)

Sources: `GET /api/wasm`, the Anjoman scoring docs, and [telegraph-wasm-baseline](https://github.com/telegraphprotocol/telegraph-wasm-baseline) at `702b82c`. Nothing was trained or registered.

## The two families

| | CODE_PATCH_VERIFY | SECURITY_REVIEW |
|---|---|---|
| Family / class | `CODE_PATCH_VERIFY`, judgment | `SECURITY_REVIEW`, judgment |
| Intent under it | `CODE_PATCH_VERIFY_GENERAL` | `SECURITY_REVIEW_GENERAL` |
| Champion | registration **1557** | registration **1059** |
| Champion author | `0x8b224783…` | `0x8b224783…` |
| Champion score at promotion | 0.6923 (18/26) | 0.7143 (20/28) |
| Base model on the same sample | 18/26 = 0.6923; tie-break 20/26 vs champion 21/26 | 15/28 = 0.5357 |
| Latest challenger result | 1608 lost a tie-break 22/28 vs champion's **25/28** | 1207: 15/28 vs champion's 17/28 |
| Waiting to be tested (registered today) | 1766, 1774 | 1767, 1775 |
| Entries so far | 34 | 28 |

## Win rule

- A challenger must win **at least 2 more pairs** than its opponent (the live champion, or the base model if there is none) on the same hidden pairs with the same references.
- A tie on the main sample can go to up to 2 tie-break rounds (seen on 1557 and 1608).
- At least 10 scored pairs; a family child with ≥10 pairs needs ≥60% wins.
- Before that: your hosted endpoint must order ≥70% of **15 public pairs** correctly within 30 minutes. Several CODE_PATCH_VERIFY entries failed right here (40–67%).

## Foundation model

- `minicheck-deberta-v3-large`, a fine-tune of `lytang/MiniCheck-DeBERTa-v3-Large` (MIT), about 435M parameters.
- Identity (SHA-256 of `foundation.json`): `ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726`.
- **Max 512 tokens.** Input: `### Task:` (first 400 characters of the question), `### Reference:` (first 700 characters), `### Answer:`.
- Score: `logit[1] - logit[0]`.

## Adapter kit

| Item | Value |
|---|---|
| Repo | `telegraphprotocol/telegraph-wasm-baseline`, MIT, commit `702b82c` (2026-12-05) |
| Requirements | Linux x86_64, Python 3.10+, Go 1.25.7+, C compiler; `torch>=2.6,<3`, `transformers==4.56.0`, `peft==0.18.0`, `accelerate==1.12.0` |
| LoRA | rank **8** default (1–16 allowed), alpha **16**, dropout 0.1 |
| Targets | `query_proj`, `value_proj`; `classifier` head trained in full and saved |
| Training defaults | 3 epochs, lr 1e-4, weight decay 0.01, batch 1 × accumulation 16, gradient checkpointing, 15% held out |
| Package | one `lora-v2` `.safetensors` (`format_version="2"`), at most 64 MiB (about 6.8 MB at rank 8) |
| Hash | Ethereum Keccak-256 of the final file |

## Gate and test procedure

1. **Dataset gate** (`--check-data`, no model needed): unique `rejected` ≥80%; no single `rejected` >2%; identical pairs ≤1%; "pick the longer/shorter" ≤65%; held-out leakage ≤10%; bag-of-words probe ≤65%.
2. **Train**, then the local evaluation gate: pairwise accuracy ≥0.65 **and** at least 0.10 above the length-only baseline.
3. **Export** with `tools/minicheck/export_adapter.py --class judgment --intent <FAMILY> --max-tokens 512`.
4. **Validate**: `adapterbuild lora --score` (loads the real model, scores twice, bits must match).
5. **Serve**: `adapterexec` behind public HTTPS (`POST /runnable`).
6. **Register**, then the network runs the public-pair check, structural checks and the hidden competition.

## Pair format and two real examples

`{prompt, truth, chosen, rejected}`. The kit skips rows without `truth` (or `reference`).

**1. From the Anjoman docs** (the only published row in this format we found; illustrative):

```json
{"prompt":"Review this Go function for bugs: func div(a, b int) int { return a / b }","truth":"The function panics with a division by zero when b is 0. It should check b first and return an error instead of dividing.","chosen":"It panics when b is 0. Check b and return an error instead of dividing.","rejected":"Looks fine, no issues."}
```

**2. Built by us from [HumanEvalPack](https://huggingface.co/datasets/bigcode/humanevalpack) `Python/0`** (MIT): real buggy and fixed code; the wording of `truth`/`chosen`/`rejected` is ours.

```json
{"prompt":"Verify this patch to has_close_elements(numbers, threshold). Before: distance = elem - elem2. After: distance = abs(elem - elem2). Does it fix the defect where the function reports close elements that are far apart?","truth":"Yes. Without abs() any pair with elem smaller than elem2 gives a negative distance, which is always below a positive threshold, so the function returns True wrongly. abs() compares the real gap and fixes it.","chosen":"The patch fixes it: the signed difference was negative for half of the ordered pairs, so it passed the threshold test even for distant values. abs() removes that.","rejected":"The patch changes nothing: the loop visits both orders of each pair, so the sign of the difference does not matter here."}
```

A single row like this does not pass the dataset gate; a training set needs many, with negatives that look like the positives.

## Kaggle free GPU

- Quota: 30 GPU-hours a week, P100 or 2× T4, 12-hour sessions.
- The training step is plain Python and PyTorch, so it should run on Kaggle with internet enabled (the training weights are 1.7 GB, on top of the released foundation files). **Not tested.**
- Estimate, **not measured**: 1–2 GPU-hours per run for about 2,000 pairs × 3 epochs on a T4; 5–10 hours for one family including reruns. Well inside the free quota.
- Kaggle cannot host the runnable endpoint. That needs a public HTTPS host that stays up through validation; on CPU the docs report 13–14 s per 512-token text on a laptop. A laptop with a tunnel is one free option (**not tested**). Hugging Face Docker Spaces now need a paid plan.

## Bond and registration

- Bond: **$0.10 test USDC** per adapter, returned on deregistration.
- `approve(diamond, 100000)` on test USDC, then
  `registerWasm(bytes32 wasmHash, string wasmUrl, string intent, address feeAddress, string wasmRunnableUrl)` on the diamond, with `intent` = the **family** name.
- `wasmUrl`: public HTTPS or IPFS, immutable bytes.

## Competition

- Since 17 December: **300 adapter registrations in 84 families**, 166 by one author (`0x8b224783…`) and 74 by another (`0xb3fb14…`); 25 became canonical, 101 are waiting.
- `0x8b224783…` holds 68 of the 80 live champions.
- **44 judgment families have no champion; 23 of those have never had a registration**: AGENT_TASK, CLOUD_RESOURCE_USAGE, CONTENT_VERIFICATION, CREDIT_SCORE_VERIFY, DEEPFAKE_DETECTION, EMBEDDING_GENERATION, ENTITY_EXTRACTION, FLIGHT_AVAILABILITY, FRAUD_DETECTION, HOTEL_AVAILABILITY, IMAGE_VERIFICATION, KYC_BIOMETRIC_LIVENESS, LANGUAGE_GENERATION, MEDIA_AUTHENTICITY_CHECK, SEMANTIC_SIMILARITY, SPEECH_TO_TEXT, TASK_COMPLETION, TELEGRAPH_KNOWLEDGE, TEXT_AUTHENTICITY_CHECK, TEXT_GENERATION, TEXT_TO_SPEECH, TRAVEL_TRANSIT_LOCK, VIDEO_VERIFICATION.

## Verdict

Taking these two champions is the hard route. For the award, **new coverage in empty families** is the better one: the judges count distinct capabilities, the opponent there is only the base model, and canonical status is not required to qualify.
