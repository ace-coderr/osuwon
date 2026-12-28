# Osuwon Mailguard

Reads an email domain’s SPF, DMARC and MX records and says what they ask a receiver to do.

- **Intent:** `EMAIL_SECURITY_GENERAL`
- **Telegraph registration:** 7090, live. Rejected on 24 December and resubmitted on 25 December; accepted on 26 December without a graded question, after the node said it could not validate it on its side within 24 hours (cause given: adapter) (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/7090))
- **Live endpoint:** `https://osuwon-mailguard.ace-won.workers.dev/mailguard`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/mailguard/

## Try it

```bash
curl -s "https://osuwon-mailguard.ace-won.workers.dev/mailguard?domain=google.com&record_type=MX"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "lookup_ok": true,
  "records": [
    "10 smtp.google.com."
  ],
  "protection": "enforced"
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer. The hash leaves out read times and TTLs, so the same records give the same `sha256` ([why](../../evidence/record-order-fix.md)).

## When it refuses

```bash
curl -s "https://osuwon-mailguard.ace-won.workers.dev/mailguard?domain=not%20a%20domain&record_type=MX"
```

`HTTP 400` `{"error": {"code": "invalid_input", "message": "\"not a domain\" is not a domain name", "retryable": false}}`

## What it adds to the Intent

It reports a null MX and a DMARC policy inherited from the parent domain, and says nothing about DKIM it cannot see. Other miners here check more (DKIM selectors, MTA-STS, SPF lookup limits), so it is alternative supply.

## Sources and licences

- Public DNS, through Cloudflare's 1.1.1.1 resolver: Records as their owners publish them

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- DKIM cannot be checked without the sender’s selector.
- SPF includes are not followed.
- What a policy asks is not what every receiver does.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-mailguard/test/*.test.ts
```

8 of 8 tests passed on 26 December 2026. They run without any account or network key.

- [new-miners-24dec.md](../../evidence/new-miners-24dec.md): cases committed first
- [mailguard-rejection.md](../../evidence/mailguard-rejection.md): why the node first rejected it
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-mailguard
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner. `index.ts` takes the request; the work is in `logic.ts`
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file registered with Telegraph. The node holds its hash, so it is not edited
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all thirteen

All thirteen miners: [the repository](../../README.md).
