# Osuwon Extract

Pulls the fields you name out of a document, and leaves a field empty when the document does not hold it.

- **Intent:** `CONTENT_EXTRACTION_GENERAL`
- **Telegraph registration:** 6716, live, approved 21 December after passing 4 of 5 graded questions (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/6716))
- **Live endpoint:** `https://osuwon-extract.ace-won.workers.dev/extract`, POST, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/extract/

## Try it

```bash
curl -s "https://osuwon-extract.ace-won.workers.dev/extract" \
  -H "content-type: application/json" \
  -d '{"content": "Invoice HF-20931 from Harbour Freight Ltd. Total due GBP 2,220.00 by 11 January 2027.", "fields": "invoice number, vendor, total, due date"}'
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "fields": {
    "invoice number": "HF-20931",
    "vendor": "Harbour Freight Ltd",
    "total": "GBP 2,220.00",
    "due date": "11 January 2027"
  }
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-extract.ace-won.workers.dev/extract" \
  -H "content-type: application/json" \
  -d '{"content": "", "fields": "total"}'
```

`HTTP 400` `{"error": {"code": "invalid_input", "message": "content is required", "retryable": false}}`

## What it adds to the Intent

Rules read totals, dates, emails, phone and invoice numbers before a model is asked, and a value is kept only if it appears in the document, so a missing field stays empty instead of being invented.

## Sources and licences

- Granite 4.0 H Micro, on Cloudflare Workers AI: Apache-2.0
- Mistral Small 3.1 24B, on Cloudflare Workers AI: Apache-2.0
- gpt-oss-20b on Groq, only when Cloudflare's daily allowance is used up: Apache-2.0

It uses the open models above on a free daily allowance; everything else is rules.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- At most 8,000 characters. No images or PDFs; send their text.
- Values are copied from the document, never computed or converted.
- Links are read only from a short list of allowed sites.
- The public share of the daily model allowance is small; when it is used up the answer is `429 daily_budget_reached` until 00:00 UTC.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-extract/test/*.test.ts
```

17 of 17 tests passed on 26 December 2026. They run without any account or network key.

- [neurons-and-backup.md](../../evidence/neurons-and-backup.md): the models and the daily allowance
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
