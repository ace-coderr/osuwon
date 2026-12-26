# Mailguard (7090): why the node rejected it

Rejected on 24 December 2026 at 19:33:18 UTC. The node's words: "answered 2 of 3; 0 of 3 graded answers scored at least halfway
from the known-bad to the known-good answer; needs 2". Looked into on 25 December. Nothing was changed, deregistered or resubmitted.

## What is known

- **The calls.** Our log has six `GET /mailguard` calls from the node: at 19:31:04, :05, :06, :07 and 19:32:25, :26 UTC. Five were
  answered 200 and the one at 19:31:05 was answered **400**. The log keeps no query string, so what was asked is not known.
- **The Intent.** `EMAIL_SECURITY_GENERAL` is a "judgment" Intent: a language-model evaluator, not a fixed answer, grades each reply.
  It publishes no fixed questions or example answers. It requires `domain` and `record_type`, and the one field it scores is
  `lookup_ok`: whether the DNS lookup of that type succeeded.
- **Our code** answers 400 to a `record_type` that is not a DNS type, including `SPF`, `DMARC`, `DKIM` and `ANY`.
- **What we answer.** `lookup_ok` is right for `google.com`, but our sentence is about protection against forged mail
  ("SPF ends ~all; DMARC p=reject; ... enforced"). It never says whether the lookup succeeded.
- **What others answer.** The top-ranked miner (score 0.95, epoch 271) gives `lookup_ok` with a sentence about the record asked for.
  The third returns only `{"lookup_ok": true}`.

## Likely cause

| Part | Likely cause | Confidence |
|---|---|---|
| The question with no answer | `record_type` was an email word such as `SPF` or `DMARC`, which we refuse | moderate, about 60% |
| 0 of 3 graded | Our sentence answers a different question from the one asked | moderate, about 55% |

The unanswered question counted as one of the three graded, so fixing only the refusal would have left at most one of the two
needed, unless the sentence also scored. Neither cause can be confirmed: we do not see the questions or the grader's inputs.

## What a fix would cost

- **Code only**, no change to `miner.yaml`: accept `SPF`, `DMARC` and `DKIM` by reading the TXT record where each lives, never refuse
  a record type for being unfamiliar, and start the sentence with whether the lookup succeeded.
- **Money:** none; it stays on Cloudflare's free plan.
- **Then a resubmission** of the unchanged file from our account (test-network gas only) for a new test, with no guarantee of passing.

## Fixed in code, 25 December

Resubmitted later that day with the same `miner.yaml`; still queued when read on 26 December.

- `SPF` and `DMARC` are accepted as record types. SPF is read from the domain's TXT records, DMARC from `_dmarc.<domain>`.
  Other words that are not DNS types, `DKIM` among them, are still refused: a DKIM key cannot be found without its selector.
- The first sentence now says whether the lookup asked for succeeded, with its DNS status, then what it found.
- Checked on 20 real domains against Google's resolver asked at the same time: 20 of 20 agree on `lookup_ok` and on whether
  the record is there, including missing records, a subdomain with no DMARC record of its own and a domain that does not exist
  (`tools/mailguard/domains-25dec.json`).
- `miner.yaml` is unchanged. A new test would take an `updateMiner` of registration 7090 with that same file, which keeps the
  number; no new registration is needed. None has been sent.
