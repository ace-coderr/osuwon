# Osuwon URL

Says whether a link is safe to open, without ever opening it, and lists each check that ran.

- **Intent:** `URL_SCAN_VERDICT`
- **Telegraph registration:** 6720, live, approved 21 December after passing 3 of 3 graded questions (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/6720))
- **Live endpoint:** `https://osuwon-url.ace-won.workers.dev/url-scan`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/url/

## Try it

```bash
curl -s "https://osuwon-url.ace-won.workers.dev/url-scan?url=http%3A%2F%2Fmalware.wicar.org%2Fdata%2Feicar.com"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "safe": false,
  "verdict": "unsafe",
  "reason": "Unsafe: the link points at the EICAR antivirus test file (eicar.com); Cloudflare's security resolver blocks malware.wicar.org as malware or phishing."
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer. The hash leaves out read times and TTLs, so the same records give the same `sha256` ([why](../../evidence/record-order-fix.md)).

## When it refuses

```bash
curl -s "https://osuwon-url.ace-won.workers.dev/url-scan?url=ftp%3A%2F%2Fexample.com%2Ffile"
```

`HTTP 422` `{"error": {"code": "unsupported_url", "message": "only http and https URLs are checked", "retryable": false}}`

## What it adds to the Intent

Several miners here lean on URL feeds such as OpenPhish and URLhaus. This one uses none: DNS-level blocking, the host's address on blocklists and rules on the link itself, each reported separately. It is independent of those feeds, and will miss a page that only they list.

## Sources and licences

- Cloudflare security resolver: Cloudflare's website terms; no data licence is published
- IPsum, levels 2 and 3: The Unlicense for the file; the lists behind it keep their own terms
- Our own rules for test files and disguised links: Our own; no third-party list

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- “Safe” means no check found a problem. It is not a guarantee about the page.
- The page is never fetched, so its content is not judged.
- IPv6 hosts and links that are not http or https are refused.
- The IPsum list is due to be refreshed hourly, but the job often runs hours late. Each answer gives its date.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-url/test/*.test.ts
```

12 of 12 tests passed on 26 December 2026. They run without any account or network key.

- [phase3.md](../../evidence/phase3.md): how the sources were chosen
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
node tools/feeds/seed.mjs url --local   # fills the local copy of the blocklists
cd miners/osuwon-url
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner. `index.ts` takes the request; the work is in `logic.ts`
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file registered with Telegraph. The node holds its hash, so it is not edited
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all thirteen
- [packages/feeds](../../packages/feeds): the public lists and DNS reading it shares with other miners

All thirteen miners: [the repository](../../README.md).
