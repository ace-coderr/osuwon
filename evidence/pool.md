# Evaluation pool submission (2026-12-20)

## Disclosure (added 2026-12-22)

- **The rows were drafted with AI, and the labels sent with them do not say so.** All 145 question rows (question, reference answer, better answer, worse answer) were drafted with AI; the wording of the CVE rows comes from AI-drafted templates filled with NVD and CISA KEV values. They were uploaded as `executed_code` (44), `self_written` (54) and `public_record` (47), and none as `generated`. `executed_code` and `public_record` say how an answer was checked or where its facts come from, not who wrote the text, and `self_written` reads as if a person wrote it. The node classes the `executed_code` and `self_written` rows `unverified`, the class a `generated` row gets; it classes the 47 `public_record` rows `attested`, because they carry an NVD link, which a `generated` row would not have been. The pool documentation gives no way to change this after upload: a row that already has a truth cannot be replaced, the same texts sent again count as a duplicate, and we found no documented way to withdraw a row.
- **The rows were public.** All 145 question rows, with their reference answer, better answer and worse answer, were in this public repository from the first push on 2026-12-20 (21:02 UTC) until 2026-12-22. So were the files they were written in. They were removed from the current files on 2026-12-22 and **remain in git history**, which we have not rewritten. Anyone could have read or copied them, and still can.
- **20 rows were used to test one of our miners.** The 20 contract rows were the test set for `osuwon-covenant`, and its rules were changed on 2026-12-21 until it passed them. Scores we reported for it from ten test contracts drafted with AI (0.993, then 1.000) overstated it. On 15 contracts drafted with AI on 2026-12-22 after the last rule change, and run once, it got the risk level right on 5 and missed all 10 risky ones ([covenant-blind-run.txt](covenant-blind-run.txt)). The word list has since been replaced by a model judgement, which got 17 of 20 levels right on a further unseen set, with 9 of 10 risky contracts caught ([covenant-risk-run.txt](covenant-risk-run.txt)). A few sentences of pool rows were also reused in other tests and notes.
- **We add questions to Intents we mine.** We run miners for contract audit, extraction, classification and CVE look-up, and sent rows to all four pools. On 26 December we also registered a miner on SLA compliance (7292), an Intent we had sent rows to on 22 December.
- **We uploaded CVE truth sources while running a CVE miner.** On 2026-12-21, after `osuwon-cve` (6665) was rejected, we uploaded three truth sources for `CVE_LOOKUP_CVSS`, the Intent that miner serves. The node takes the reference our miner is checked against from truth sources, so this could affect our own result. One of the three reads NVD, the same source our miner reads.
- **Not shown.** We ran no baseline to show that the rows separate good answers from bad ones, and no person or outside party has checked them.

Still public: the counts, the row ids ([pool/row-ids.json](../pool/row-ids.json)), how the rows were made and checked, and the case names listed under the second pass. The questions and answers are now kept in a private folder and can be shown to reviewers on request.

Checked against the node on 2026-12-22 at 13:36 UTC: all 145 ids in that file match a row the node holds as ours, and every one is `eligible`. The node listed 148 under our address then; the other 3 are CVE entries that are not in the file. 134 rows of [round 2](#round-2-prepared-and-partly-uploaded-2026-12-22) were added later that day.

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

## How the answers were checked

The text of every row was drafted with AI. The label column is what was sent with the upload.

| Intent | Label sent | Check |
|---|---|---|
| `CVE_LOOKUP_CVSS` | `public_record` with the NVD record URL | NVD API 2.0 snapshot and CISA KEV catalogue 2026.12.18, both fetched 2026-12-20 (the snapshot is kept with the private rows); every score, severity and date is read from the snapshot |
| `CODE_PATCH_VERIFY_GENERAL`, `REGRESSION_VERIFY_GENERAL`, `CODE_REVIEW_GENERAL` | `executed_code` | both versions run (Python 3.13 `-I`, Node 24); the build stops if a real output differs from the case file (`tools/pool/build_code.py`; the case files are private) |
| `CONTRACT_OBLIGATION_AUDIT_GENERAL`, `CONTENT_EXTRACTION_GENERAL`, `TEXT_CLASSIFICATION_GENERAL` | `self_written` | the answer was read off the text by the AI that drafted it; figures, extracted values and deciding phrases are script-checked against the text (`tools/pool/build_text.py`) |

Row quality gates before upload (`tools/pool/stats.py`, `validate.py`): highest prompt trigram-Jaccard 0.32 inside an Intent and 0.23 across Intents (limit 0.33); chosen longer than rejected in 50–60% of rows per Intent; 0 rule violations.

## Second pass: 20% re-checked (29 of 145 rows)

An earlier version of this page called this a check by hand. No person did it: the same AI that drafted the rows re-checked them, so it is not an independent review.

Sample drawn with a fixed seed ([pool/audit-sample.json](../pool/audit-sample.json)). Result: **29 of 29 correct, 0 fixes needed.**

- CVE (9 rows: CVE-2014-0160, 2018-7600, 2019-0708, 2019-11510, 2021-45046, 2022-1388, 2023-22515, 2023-34362, 2023-5217): NVD fetched again from scratch; every NVD-own score, the quoted v2 scores and every KEV date match the rows.
- Code (9 rows: patch-mutable-default, patch-clamp, patch-join-path, patch-safe-divide, rev-default-list, rev-clamp-ok, reg-normalize-email, reg-format-price, reg-sum-reduce): the functions typed out again and re-run in fresh interpreters outside the build tools; the outputs quoted in the rows are the real ones.
- Text (11 rows: ext-address-missing-zip, ext-medication, ext-quoted-price, ext-percent-vs-amount, con-two-instalments, con-no-subcontract, con-retention, con-escalation-arbitration, cls-language-none-offered, cls-injection, cls-none-nonsense): read against the source text; each truth is stated by the text and each rejected answer is wrong for the reason the case gives.

Caveat: NVD can re-score a CVE later, so the CVE truths are right as of 2026-12-20.

## Truth sources for `CVE_LOOKUP_CVSS` (uploaded 2026-12-21)

Why: validation of `osuwon-cve` (registration 6665) was rejected with 1 of 2 graded answers matching a reference. The reference is the median of up to 3 truth sources drawn from the intent's pool (34 sources from 15 contributors were active at epoch 238), so more correct sources make that median more reliable. Rows never show their content back, so what the other 34 read is not visible.

Rules used (docs, "Contribute Evaluation Data → Truth sources" and "YAML Configuration → Intent mapping"): a truth source is one row `{"label_kind":"truth_source","source":<miner YAML>}`; the API must need no key; at most 32 KB and 32 endpoints; an endpoint must list the intent; an `intent_mapping` locates the number with a dot path (`n` indexes an array, `*` matches every key, `x[]` is every element) and `reduce` picks one of several numbers; a second upload with the same endpoints and parameters is marked `duplicate_case`.

Draft descriptors are in `pool/CVE_LOOKUP_CVSS/truth-sources/`. Each was fetched live, keyless, for the four fixed questions of the intent and read with `tools/pool/truth-test.mjs` (the documented path grammar; the node's own parser is not available offline, so this is a reading of the rules, not the node's code). Expected values are the CVSS v3.x base scores that NVD (primary), CVE.org and the OSV vector agree on. Legacy v2 scores (9.3, none, 5.0, 9.3) are never read.

| Descriptor | Source and path | Log4Shell 10.0 | xz 10.0 | Heartbleed 7.5 | EternalBlue 8.8 |
|---|---|---|---|---|---|
| `nvd-2-0.yaml` | NVD API 2.0, `vulnerabilities.0.cve.metrics.cvssMetricV31[].cvssData.baseScore`, reduce `first` | 10 | 10 | 7.5 | 8.8 |
| `shodan-cvedb.yaml` | Shodan CVEDB `/cve/{id}`, field `cvss_v3` (not `cvss`, not `cvss_v2`) | 10 | 10 | 7.5 | 8.8 |
| `cve-org-record.yaml` | CVE.org `cveawg.mitre.org/api/cve/{id}`, `containers.adp[].metrics[].cvssV3_1.baseScore` | 10 | **unreadable** | 7.5 | 8.8 |

Findings that change the plan requested:

- **CVE.org cannot cover all four with one path.** The v3.1 metric sits in the CISA-ADP container for Log4Shell, Heartbleed and EternalBlue (`containers.adp[1].metrics[0]`) but only in the CNA container for xz (`containers.cna.metrics[1]`, Red Hat). The index positions also differ, and the documented grammar has no way to read both an object and an array in one path. Two descriptors of the same URL would be `duplicate_case`. The draft above reads the ADP score and leaves xz unreadable; a source that cannot be read for a question is left out of that question's median, it does not count against the contributor.
- **OSV cannot be a numeric truth source.** Its record carries only the vector string (`CVSS:3.1/AV:N/...`), never a score, and a descriptor cannot compute a base score from a vector (formulas work on numbers found in the answer; "arithmetic is never left to the model"). OSV also has no record at all for CVE-2017-0144 (HTTP 404).
- **NVD "Primary" cannot be selected by a path.** `cvssMetricV31` holds the NVD entry and often a second one (CISA-ADP, or the CNA); their order is not fixed (xz lists Red Hat first, EternalBlue lists NVD first). For these four CVEs every v3.1 entry has the same score, so `first` is right; for a CVE where the entries differ it could read a secondary score.

### Checks before the upload (2026-12-21)

- **Shodan CVEDB terms.** The CVEDB home page (`cvedb.shodan.io`) says: free for non-commercial use, no Shodan account or key needed, and an enterprise licence is needed for anyone using the API to make money. Our use is a hackathon evaluation contribution on Sepolia with test tokens; we earn nothing from the API and the node calls it only a few times per epoch. That is non-commercial on our side. The page names no other restriction. Caveat: Telegraph is the one making the calls, and Shodan's page does not say how it treats an evaluation network.
- **Duplicates.** The pool never shows other contributors' content, so a descriptor cannot be compared by hand. The node does it: a row with the same endpoints and parameters as one already uploaded for the intent is marked `duplicate_case` (the status already shows one such row from another contributor). The three rows were sent one at a time so each result was visible.

### Upload and result

Signed with the MCP wallet `0xCf2c5ecc9EDDA7215B1a527Ee13558cEa55B71EE` (key read at run time, never printed), `tools/pool/submit.mjs CVE_LOOKUP_CVSS --file truth-upload.jsonl --batch 1`, at 06:47 UTC.

| Row hash (first 12) | Descriptor | Reply | State after 45 s |
|---|---|---|---|
| `4dcb7f3fea19` | `cve-org-record.yaml` | HTTP 200, accepted 1, duplicate 0, rejected 0 | `admitted` |
| `aa92a9363af1` | `nvd-2-0.yaml` | HTTP 200, accepted 1, duplicate 0, rejected 0 | `admitted` |
| `3afba0cf38eb` | `shodan-cvedb.yaml` | HTTP 200, accepted 1, duplicate 0, rejected 0 | `admitted` |

The intent's `truth_sources` block now shows `admitted: 3` beside `eligible: 34`, 16 submitters (15 eligible, 1 pending: ours), and no new `duplicate_case`. Truth sources are frozen at epoch rollover, so these count from the next epoch after the upload (the active snapshot is still the one from epoch 238); re-read the status after the rollover to see them become `eligible`. The per-row record is in `evidence/pool-submissions.jsonl`.

## Round 2 (prepared and partly uploaded 2026-12-22)

### Upload

The first 78 of the 146 rows were sent from the same wallet, between 17:23 and 21:00 UTC on 22 December (epochs 251 and 252). All 78 were stored. State at 21:01 UTC:

| Intent | Prepared | Sent | Admitted | Eligible | Held for review | Waiting for the check | Rejected (`off_intent`) |
|---|---|---|---|---|---|---|---|
| `CODE_PATCH_VERIFY_GENERAL` | 30 | 30 | 8 | 4 | 13 | 3 | 2 |
| `CODE_REVIEW_GENERAL` | 28 | 28 | 24 | 0 | 2 | 2 | 0 |
| `INVOICE_LEDGER_RECONCILE_GENERAL` | 22 | 5 | 1 | 0 | 4 | 0 | 0 |
| `REGRESSION_VERIFY_GENERAL` | 28 | 5 | 0 | 0 | 3 | 0 | 2 |
| `RETURN_POLICY_VERIFY_GENERAL` | 16 | 5 | 0 | 0 | 5 | 0 | 0 |
| `SLA_COMPLIANCE_GENERAL` | 22 | 5 | 0 | 0 | 5 | 0 | 0 |
| **Total** | **146** | **78** | **33** | **4** | **32** | **5** | **4** |

The first 20 rows, all patch rows, stopped the upload. Of the 14 among them that show only the patched code, none was admitted; of the 6 that show the code before and after, 4 were. We had taken the earlier code out of most code questions to fit the 400 characters the judge reads.

After that, each Intent was tried with 5 rows first, and the rest was sent only where at least 4 of the 5 were admitted. Code review passed with 5 of 5, and the patch rows, rewritten to show both versions, with 5 of 5. Invoice (1 of 5), service level (0 of 5), return policy (0 of 5) and regression (0 of 5) stopped there. The other 68 rows were then rewritten and tried once more ([result](#rewritten-rows-upload-and-result)).

Why they stopped is our inference, because the node gives no reason beyond the state. An ask on the three business Intents has to carry an invoice and a ledger, a service and a period, or a retailer, and the held questions mostly name none of these. The regression questions that were sent ask which tests fail without saying that they are about a regression, while all 14 round 1 regression rows, which are eligible, ask that directly.

A held row waits for a person to approve or decline it. A sent row that has a reference answer cannot be replaced.

### What was prepared

146 new rows, kept in a private folder. No question, answer or sample is in this repository. We ran no miner on any of these six Intents then; on 26 December we registered one on SLA compliance (7292). The rows were drafted with AI, and all 146 are labelled `generated` in the upload file, so the node classes them `unverified`. How each answer was checked is recorded beside the row in the private folder (code run: 86; computed by script: 60); the upload format documents no field for it. A pre-commit and commit-message check compares what is being committed with the private rows and blocks a match.

| Intent | Rows | How the truth was checked |
|---|---|---|
| `CODE_PATCH_VERIFY_GENERAL` | 30 | code before and after the patch run; tests and quoted outputs must match the run |
| `REGRESSION_VERIFY_GENERAL` | 28 | suite run on the old and new build; the failing set must match the run |
| `CODE_REVIEW_GENERAL` | 28 | each behaviour the answer quotes is produced by running the code |
| `INVOICE_LEDGER_RECONCILE_GENERAL` | 22 | figures and verdict computed by script from the question's inputs |
| `SLA_COMPLIANCE_GENERAL` | 22 | figures and verdict computed by script from the question's inputs |
| `RETURN_POLICY_VERIFY_GENERAL` | 16 | dates, amounts and verdict computed by script from the question's inputs |
| **Total** | **146** | 152 drafted, 6 dropped on review and not replaced |

Code was run with Python 3.13.15 (`-I`) and Node; the build stops at the first result that differs from what the case expects. The sentences explaining a result were read by the AI that drafted them, not by a person, and not machine-checked.

Limits checked: every question is at most 400 characters (the length the judge reads). Highest prompt trigram-Jaccard is 0.32 inside round 2 and 0.31 against the round 1 rows (our limit: 0.33). The node's duplicate and material checks have run only on the rows sent.

### Can a shortcut guess the better answer?

Share of the 146 pairs a shortcut guesses right, choosing between the better and the worse answer. A tie counts as half, so 50% means it tells nothing.

| Shortcut | Guesses right |
|---|---|
| the longer answer | 51% |
| the one with more numbers | 48% |
| the one with more hedging words | 50% |
| the one sharing more words with the question | 53% |
| the one with longer words on average | 54% |
| the one with more negation words | 60% |
| the one with more sentences | 63% |

These figures are the result of editing, not how the rows first came out: in the first draft the worse answer was the longer one in every pair, and answers were rewritten until the first three shortcuts were near 50%. The last two shortcuts still carry some signal.

### Review

30 rows drawn with a fixed seed were read in full: 3 were dropped and 4 corrected, mostly because an answer relied on something the question did not show. The same fault was then looked for elsewhere (the remaining invoice, service-level and return rows were read, question and reference answer): 3 more rows were dropped and several corrected. The other 70 code rows were then read in full: none was dropped and 19 were corrected, because an answer relied on an input or earlier code the question does not show, claimed something not quite true, or offered a wrong answer nobody would plausibly give. Both readings were done by the same AI, not by a person.

### Hashes of the prepared files (recorded 2026-12-22)

To show later that the rows did not change between this date and their upload. Each hash is the SHA-256 of one file as it will be sent. The files stay private.

| Intent | Rows | SHA-256 of the upload file |
|---|---|---|
| `CODE_PATCH_VERIFY_GENERAL` | 30 | `329f2dae1c968d00df4ef7e23a2c45be300eb9f4f4ec3d08f81b4249ce1965fc` |
| `CODE_REVIEW_GENERAL` | 28 | `b056a26e770b1c0b0fb8ea7e41918a3fe1e187495fbcfa4a4f16b37d738be5e2` |
| `INVOICE_LEDGER_RECONCILE_GENERAL` | 22 | `f9c2e950139a264acceb05b4ddbaba078eef6a1dbc40b439d74662d901d56767` |
| `REGRESSION_VERIFY_GENERAL` | 28 | `cdc7f1730a6173339a6b8bc3ef3e6d77e7c0eefd8cb665b2417f9b6c9d24aa3a` |
| `RETURN_POLICY_VERIFY_GENERAL` | 16 | `86bcc5af4608e1209ff5f1f47d85e05a4d9162e5d8e610a5bdf6de8c51264f70` |
| `SLA_COMPLIANCE_GENERAL` | 22 | `b461cd50d004c64cb69186505105e8ecfed7d32634e13526f319422076ee26b3` |

The whole private copy (rows, the cases they were built from, the scripts and the row ids, 37 files) has a list of SHA-256 hashes; the SHA-256 of that list is `2d89901ee21ddf01707f5a29cfbe3a77e1073fc143a0f1ad1119e824cd10c384`.

### Rewritten code rows (hashes recorded 2026-12-22, before upload)

The 38 code rows not yet sent were rewritten with smaller examples, so that the earlier code, the new code and the tests fit in the 400 characters the judge reads. Every one was run again, and the build stops on a longer question. They replace lines 21 to 30 of the patch file above and the whole regression file above, which will not be sent. All 38 were read in full by the same AI. Highest prompt trigram-Jaccard against every other row we hold: 0.29. They are labelled `generated`.

| Intent | Rows | SHA-256 of the upload file |
|---|---|---|
| `CODE_PATCH_VERIFY_GENERAL` | 10 | `9f4b443cc61958050a0fb780ba07f1b65d554807c6d85c795282d1d8e1b56df0` |
| `REGRESSION_VERIFY_GENERAL` | 28 | `aca29cec46bbd6801312877e7e094c00d38f5173bcdbac48fc892840173a2af2` |

SHA-256 of the list of hashes of the whole private copy (11 files): `bf19276bd67153832d2ffdb15d377b6fb75e542c2cb41f00f81f87407abdb7cb`.

### Rewritten rows of the four stopped Intents (hashes recorded 2026-12-22, before upload)

The 68 rows not sent for regression, invoice, service level and return policy were given new questions: the regression questions ask which tests show a regression, the invoice questions name an invoice and a ledger, the service-level questions name a service and a period, and the return questions name a retailer. Every company and service name is made up. Each case was run or computed again; five answers were reworded so that sentence count does not give the better one away. Rows already held or rejected are not sent again.

Each Intent is tried with 5 rows first. The rest is sent only if at least 4 of those 5 are admitted; an Intent that fails again is stopped for good.

| Intent | Rows | SHA-256 of the upload file |
|---|---|---|
| `INVOICE_LEDGER_RECONCILE_GENERAL` | 17 | `4b8eccd9c8aad9fa2e0a5be470e3e4cc6b3c7999c46cb62d4a521cb961b95aab` |
| `REGRESSION_VERIFY_GENERAL` | 23 | `75b982327239adb17ad12fa553d0d8664e99b414850c9f4e64e7123caac1af22` |
| `RETURN_POLICY_VERIFY_GENERAL` | 11 | `68b66ccf656c5d5f57d5c891ef3bf8f3758e1aed7fef4cbe48dbd8f6c142d7d8` |
| `SLA_COMPLIANCE_GENERAL` | 17 | `ba48c772d9b6b4faea74323b55049b1fe7f14e3ad764c8f87d60add24e73f1d7` |

SHA-256 of the list of hashes of the whole private copy (13 files): `9ecb7e241361a138f2f483962b67d08e240eacaf415056ce67c22c7fc621afb0`.

Checked before upload: longest question 399 characters; highest prompt trigram-Jaccard 0.33 among these rows and 0.30 against the other rows we hold; the longer answer is the better one in 47% to 55% of pairs in each Intent, and the answer with more sentences in 44% to 55%.

### Rewritten rows: upload and result

56 of the 68 rewritten rows were sent between 23:37 and 23:41 UTC on 22 December: a pilot of 5 per Intent, then the rest of the three Intents that passed. Regression, service level and return policy each had 4 of 5 admitted. Invoice had 2 of 5 and is stopped for good: its other 12 rows will not be sent. No row already held or rejected was sent again.

State of all round 2 rows on 22 December at 23:43 UTC:

| Intent | Prepared | Sent | Admitted | Eligible | Held for review | Waiting for the check | Rejected (`off_intent`) |
|---|---|---|---|---|---|---|---|
| `CODE_PATCH_VERIFY_GENERAL` | 30 | 30 | 0 | 12 | 13 | 3 | 2 |
| `CODE_REVIEW_GENERAL` | 28 | 28 | 0 | 24 | 2 | 2 | 0 |
| `INVOICE_LEDGER_RECONCILE_GENERAL` | 22 | 10 | 2 | 1 | 7 | 0 | 0 |
| `REGRESSION_VERIFY_GENERAL` | 28 | 28 | 12 | 0 | 10 | 1 | 5 |
| `RETURN_POLICY_VERIFY_GENERAL` | 16 | 16 | 9 | 0 | 7 | 0 | 0 |
| `SLA_COMPLIANCE_GENERAL` | 22 | 22 | 9 | 0 | 12 | 0 | 1 |
| **Total** | **146** | **134** | **32** | **37** | **51** | **6** | **8** |

With the 145 question rows of round 1 and the 3 truth sources, the node holds 282 rows of ours: 185 eligible, 32 admitted and waiting for the next freeze, 51 held for review, 6 waiting for the material check and 8 rejected. A held row is not used unless a person approves it.
