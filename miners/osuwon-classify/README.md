# Osuwon Classify

Picks the one label from your list that fits a text, with a reason and a confidence level.

- **Intent:** `TEXT_CLASSIFICATION_GENERAL`
- **Telegraph registration:** 6717, live, accepted 22 December with no graded question (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/6717))
- **Live endpoint:** `https://osuwon-classify.ace-won.workers.dev/classify`, POST, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/classify/

## Try it

```bash
curl -s "https://osuwon-classify.ace-won.workers.dev/classify" \
  -H "content-type: application/json" \
  -d '{"text": "I was charged twice this month.", "categories": "billing question, bug report, feature request"}'
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "category": "billing question",
  "reason": "The text expresses a concern about being charged twice, which is related to billing or payment issues.",
  "confidence": 0.95
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-classify.ace-won.workers.dev/classify" \
  -H "content-type: application/json" \
  -d '{"text": "Hello"}'
```

`HTTP 400` `{"error": {"code": "invalid_input", "message": "categories is required", "retryable": false}}`

## What it adds to the Intent

It does only classification: two readings with the labels in opposite order, a third if they differ, and never a label outside your list. It is alternative supply.

## Sources and licences

- Granite 4.0 H Micro, on Cloudflare Workers AI: Apache-2.0
- Mistral Small 3.1 24B, on Cloudflare Workers AI: Apache-2.0
- gpt-oss-20b on Groq, only when Cloudflare's daily allowance is used up: Apache-2.0

It uses the open models above on a free daily allowance; everything else is rules.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Always one label from your list. If none fits, the closest is returned.
- Confidence is a fixed level for how far the readings agreed, not a measured probability.
- Text up to 6,000 characters and 2 to 30 labels.
- The public share of the daily model allowance is small; when it is used up the answer is `429 daily_budget_reached` until 00:00 UTC.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-classify/test/*.test.ts
```

11 of 11 tests passed on 26 December 2026. They run without any account or network key.

- [classify-score.md](../../evidence/classify-score.md): its network scores and what we do not know about them
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

The model calls use Cloudflare Workers AI and the daily limits use Cloudflare D1, so this one needs your own Cloudflare account: `npx wrangler login`, then `npx wrangler dev` in this folder. You do not need any of it to call the live endpoint.

## Where the code is

- [src/](src): the miner. `index.ts` takes the request; the work is in `logic.ts`
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file registered with Telegraph. The node holds its hash, so it is not edited
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all thirteen

All thirteen miners: [the repository](../../README.md).
