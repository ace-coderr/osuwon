# Protecting the free Workers AI allowance (21 December 2026)

> The test cases and contracts behind these results were drafted with AI (note added 2026-12-22).

> The shares described here were divided further on 2026-12-22: see [reviewer-limits.md](reviewer-limits.md).
> Covenant's figures here predate its risk judge: it now takes about 16 to 19 neurons a contract, and 121 at the length limit.

We stay on the Workers Free plan: 10,000 neurons a UTC day, no money spent.

## What used it

Cloudflare's analytics (Workers AI, by hour) shows 11,979 neurons on 20 December, 7,396 of them in the 19:00 UTC hour (263 calls),
which is the node-check reruns of covenant (the dearest request) before the budget guard went in at about 19:59. Our counter said 11,978.7 for the
same day, so the counter is accurate. Today Cloudflare measured only 849 neurons (06:00-07:59) and began answering error 4006 at 08:00. Cloudflare
bills usage hours late, which is the best explanation, and why our own counter is the source of truth.

## What changed

1. **Cap.** `PUBLIC_LIMIT` 8,000 -> 2,000. Every caller except the node (our own tests and tools, the public) is refused once the day's total reaches
   2,000; the node's addresses keep going to 10,000. A call Cloudflare itself refuses with 4006 spent nothing, so its reserve is now given back
   (today's counter read 2,495 against 849 measured, because refused calls had stayed counted).
2. **Cost per request.** Rules first, a cheaper model first, shorter prompts, smaller reply caps:
   - covenant: duties worded shall/must/will are read by rule. The model sees only clauses worded another way, in a compact reply `{"o":[{"c","p","a"}]}`
     (cap 100 + 60 tokens per clause, at most 450), Granite first. If it cannot answer, those clauses are restated from the text and the answer still comes.
   - extract: fields found by rule or by a "Label: value" line need no model; only the rest are asked, Granite first and Mistral only for fields Granite left empty.
   - classify: two Granite readings in opposite order; Mistral reads once only if they disagree.
   - all three: the wrapper around every prompt shrank from about 170 to about 125 characters (it is paid for on every call), and reply caps are sized to the request.
3. **Backup provider.** `askJson` sends a request to Groq only when Cloudflare says 4006 and only if the Worker secret `BACKUP_AI_KEY` exists. No key, nothing leaves Cloudflare.

## Neurons per request, measured offline on our recorded inputs

`node tools/neurons/measure.mjs <label>` runs each miner for real with a stand-in model that records the request (messages, `max_tokens`, model) and answers in the
format asked; tokens use the budget guard's own estimator (which errs high). "Reserve" is the most a call can cost (input + reply cap), what the counter takes before a
call. "Typical" uses the stand-in's reply length. Inputs: node-check cases for all three, plus the 20 pool contracts and the 10 fresh contracts for covenant (40 in all).

| miner | inputs | reserve before -> after | typical before -> after | worst reserve before -> after | requests with no model call |
|---|---|---|---|---|---|
| covenant | 40 | 74.2 -> 0.7 (-99%) | 23.5 -> 0.4 | 75.8 -> 2.7 | 27 of 40 |
| extract | 10 | 51.8 -> 12.4 (-76%); 20.9 if every field escalates to Mistral | 22.5 -> 8.8; 14.5 if every field escalates | 81.1 -> 48.7 | 0 of 10 |
| classify | 10 | 28.9 -> 2.5 (-91%) | 21.7 -> 1.7 | 30.0 -> 2.5 | 0 of 10 |

In 2,000 neurons that is, by reserve, 26 -> 2,857 covenant requests, 38 -> 97 (or 95) extract, 69 -> 800 classify. All 60 requests were still answered (200).
Files: `evidence/neurons-before.json`, `neurons-after.json`, `neurons-after-escalating.json`.

What this does not show: answer quality. Granite is a 3B model. For classify and extract every value is checked against the text and a miss goes to the larger model, but
no offline test can show how often the small model is right on real inputs. That is what the five live calls after the reset are for (see the end).

## Free backup providers (read from their own pages on 21 December 2026)

| | Groq free plan | Google Gemini API free tier | Cerebras |
|---|---|---|---|
| Free limit | `openai/gpt-oss-20b` and `-120b`: 10 requests/min, 100 requests/day, 8K tokens/min, 200K tokens/day (console.groq.com/docs/rate-limits) | not checked, see terms | "Free Trial": $5 credit, 5-15 requests/min depending on model |
| Card | none stated on the free plan; confirm at sign-up | none | a valid payment method is needed for the $5 credit, which expires after 30 days |
| Your data | by default Groq does not keep inference inputs or outputs; it may log them up to 30 days to fix failures or investigate abuse, which Zero Data Retention switches off (docs/your-data) | the free tier uses inputs and outputs to "improve and develop Google products"; human reviewers may read them; "Do not submit sensitive, confidential, or personal information" (Additional Terms, Unpaid Services) | not read |
| Training | Services Agreement 4.2: Groq may not use Inputs or Outputs for training or fine-tuning without permission | yes, as above | not read |
| Serving answers in a product | the agreement defines "Customer Application" as the customer's products or services in which the Cloud Services may be integrated; section 6.3 bars reselling or sublicensing the service itself, which we do not do | in the EEA, Switzerland and UK only Paid Services may be used when making API clients available to users | Developer tier "not intended for production use" (cerebras.ai/pricing) |
| Model licence | gpt-oss-20b is Apache-2.0 | Gemini is proprietary | gpt-oss-120b Apache-2.0; Qwen and Inkling not checked |

**Recommendation: Groq, free plan, `openai/gpt-oss-20b`.** It is the only one of the three that is free with no expiry, does not train on or keep our callers' text by default, allows
integration into a product, and serves an Apache-2.0 model. Its ceiling is 100 requests a day, which is fine for a fallback that only fires when Cloudflare says 4006.
Gemini's free tier would send callers' contracts to a vendor that trains on them; Cerebras's developer tier is trial credit, needs a card and says it is not for production.

Caveats: I did not sign up, so "no card" is the page's silence, not a confirmed fact; Groq's terms were read on one page each and are not legal advice; the Groq call
(`reasoning_effort: low`, `response_format: json_object`, `max_completion_tokens` = our cap + 300) is tested against a stand-in only, never against Groq itself.
Anything sent to Groq is sent to a third party; the answer's `sources` then names it, and it only happens for a request the node or a caller made while Cloudflare refuses.

To switch it on, after creating the key, from each miner's folder (covenant, extract and classify):

    node ../../node_modules/wrangler/bin/wrangler.js secret put BACKUP_AI_KEY

No code change or redeploy is needed beyond the secret.

## Backup key and NVD key checks (21 December 2026, later)

**Backup.** `/health` of covenant, extract and classify now reports `backup_ai: true` (a boolean; the key is never returned). One request per miner was sent with the
test switch on (`TEST_4006=1` set for that deploy only, plus the header `x-test-4006: 1`, so the node's traffic was untouched), which makes the model answer Cloudflare's 4006
without calling Cloudflare. Each was then answered by Groq `openai/gpt-oss-20b` with HTTP 200 in about 1 second: covenant (obligation read from the clause), extract (merchant
name and date both correct) and classify (billing, confidence 0.95, two readings). `sources` named `groq:openai/gpt-oss-20b`, Apache-2.0, with the note that the text was sent to Groq.
The Workers were then redeployed without the variable; the same header now does nothing (`sources` empty), so the switch is inert in production.
The test found one fault: when the model gave a whole sentence as an action, the covenant sentence read "The Studio must The fee ... is due"; fixed, with a test.
A refusal by our own counter (`daily_budget_reached`, as classify just returned to this machine) does not use Groq, by design: only Cloudflare's 4006 does.

**NVD.** With the key set, two uncached CVEs (CVE-2020-1472, CVE-2019-0708) logged `nvd answered 200 to the request with the key` and no `refused the key ... retrying without it` line;
both answers were correct (10 CRITICAL, 9.8 CRITICAL). A third (CVE-2021-3156) was served from our answer cache and made no NVD call. The `miner.yaml` hash of osuwon-cve is still
`0x7958070b8fe96a876598e74ccbac52b035c5eeffa778df7c33d62c2ca8551afc`; all six hashes are unchanged.
