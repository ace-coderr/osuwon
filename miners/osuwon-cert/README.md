# Osuwon Cert

Says whether a host's TLS certificate is valid now, and shows who issued it, when it expires and why it fails.

- **Intent:** `SSL_VERIFICATION_CERT`
- **Telegraph registration:** 6896, live, approved 23 December after passing its 1 graded question (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/6896))
- **Live endpoint:** `https://osuwon-cert.ace-won.workers.dev/cert`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/cert/

## Try it

```bash
curl -s "https://osuwon-cert.ace-won.workers.dev/cert?host=expired.badssl.com"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "certificate_valid": false,
  "reason": "The certificate of expired.badssl.com is not valid: the certificate expired on 2015-04-12."
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-cert.ace-won.workers.dev/cert?host=localhost"
```

`HTTP 400` `{"error": {"code": "invalid_input", "message": "host must be a public domain name, for example example.com", "retryable": false}}`

## What it adds to the Intent

It reads the certificate the server actually presents over a raw TLS handshake, beside Cloudflare's own verification, and names the fault. Many miners here also handshake with the host, so it is mostly alternative supply.

## Sources and licences

- The host's own TLS handshake: No third-party data: the certificate is what the server presents to anyone
- Cloudflare's certificate verification: A platform check, not a data source

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Revocation is not checked.
- For a host behind Cloudflare, or one that accepts only TLS 1.3, the certificate's details cannot be read; the answer says so.
- A host that does not answer Cloudflare gets an error, not a guess.
- A certificate sent without its intermediate is called invalid, although most browsers accept it.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-cert/test/*.test.ts
```

12 of 12 tests passed on 26 December 2026. They run without any account or network key.

- [cert-krona.md](../../evidence/cert-krona.md): checks before registration
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-cert
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner. `index.ts` takes the request; the work is in `logic.ts`, `sockets.d.ts`, `tls.ts`, `x509.ts`
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file registered with Telegraph. The node holds its hash, so it is not edited
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all thirteen
- [packages/feeds](../../packages/feeds): the public lists and DNS reading it shares with other miners

All thirteen miners: [the repository](../../README.md).
