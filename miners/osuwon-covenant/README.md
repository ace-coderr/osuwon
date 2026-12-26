# Osuwon Covenant

Reads a contract and lists who owes what, by when, what is overdue and which terms expose a party, quoting the words.

- **Intent:** `CONTRACT_OBLIGATION_AUDIT_GENERAL`
- **Telegraph registration:** 6718, live, accepted 23 December with no graded question (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/6718))
- **Live endpoint:** `https://osuwon-covenant.ace-won.workers.dev/audit`, POST, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/covenant/

Before that the node rejected it twice, on 21 and 22 December ([record](../../evidence/diagnosis-6718-6665.md)).

## Try it

```bash
curl -s "https://osuwon-covenant.ace-won.workers.dev/audit" \
  -H "content-type: application/json" \
  -d '{"contract": "1. The Licensee shall pay a fee of EUR 1,200 per year. 2. This agreement renews automatically each year. 3. The Licensor may change the fees at any time without notice. 4. The Licensee accepts unlimited liability."}'
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "verdict": "Unclear",
  "summary": "Unclear as of 2026-12-26: the text reports no performance. The Licensee must pay a fee of EUR 1,200 per year; This agreement renews automatically each year; The Licensor may change the fees at any time without notice; and 1 more. Risk: unlimited; the …",
  "risk": {
    "level": "unlimited"
  }
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-covenant.ace-won.workers.dev/audit" \
  -H "content-type: application/json" \
  -d '{"contract": ""}'
```

`HTTP 400` `{"error": {"code": "invalid_input", "message": "contract is required", "retryable": false}}`

## What it adds to the Intent

Each duty is quoted word for word, a risk is kept only if the quoted words are in the contract and state it, and the answer says “not assessed”, not “low”, when the model cannot answer. At least one other miner here also computes due dates and late fees, which this one does not.

## Sources and licences

- Granite 4.0 H Micro, on Cloudflare Workers AI: Apache-2.0
- Mistral Small 3.1 24B, on Cloudflare Workers AI: Apache-2.0
- gpt-oss-20b on Groq, only when Cloudflare's daily allowance is used up: Apache-2.0

It uses the open models above on a free daily allowance; everything else is rules.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- About 1 answer in 8 on unseen contracts is wrong in some part (4 of the last 30, our own test: [record](../../evidence/covenant-stress-24dec.md)). Read the quoted words before relying on it.
- At most 6,000 characters, in English.
- Without a statement of what was delivered, the verdict is “Unclear”; performance is not assumed.
- The risk level is an AI model’s judgement against a short checklist. It can miss a risk or raise one that is not there; if the model cannot answer, it says “not assessed”.
- Not legal advice.
- The public share of the daily model allowance is small; when it is used up the answer is `429 daily_budget_reached` until 00:00 UTC.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-covenant/test/*.test.ts
```

82 of 82 tests passed on 26 December 2026. They run without any account or network key.

- [covenant-stress-24dec.md](../../evidence/covenant-stress-24dec.md): 30 unseen contracts, run once
- [covenant-risk-run.txt](../../evidence/covenant-risk-run.txt): risk level on 20 contracts
- [covenant-verdict-run.txt](../../evidence/covenant-verdict-run.txt): verdicts on 20 contracts
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

The model calls use Cloudflare Workers AI and the daily limits use Cloudflare D1, so this one needs your own Cloudflare account: `npx wrangler login`, then `npx wrangler dev` in this folder. You do not need any of it to call the live endpoint.

## Where the code is

- [src/](src): the miner. `index.ts` takes the request; the work is in `claims.ts`, `events.ts`, `facts.ts`, `logic.ts`, `risk.ts`, `stated.ts`
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file registered with Telegraph. The node holds its hash, so it is not edited
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all thirteen

All thirteen miners: [the repository](../../README.md).
