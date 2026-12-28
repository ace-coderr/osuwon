# Osuwon Footing

Says whether a domain has a DNS record, which providers organisations visibly share, what a simulated outage of one would touch, and who is recorded as depending on whom.

- **Intent:** `DNS_RECORD_LOOKUP_GENERAL`
- **Telegraph registration:** 7039, live, accepted 24 December with no graded question (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/7039))
- **Live endpoint:** `https://osuwon-footing.ace-won.workers.dev/footing`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/footing/

## Try it

```bash
curl -s "https://osuwon-footing.ace-won.workers.dev/footing?name=example.com&record_type=MX"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "has_record": true,
  "record_type": "MX",
  "records": [
    "0 ."
  ],
  "reason": "Yes. example.com has 1 MX record(s): 0 ."
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer. The hash leaves out read times and TTLs, so the same records give the same `sha256` ([why](../../evidence/record-order-fix.md)).

Who sells to a company and who relies on it, up to three steps:

```bash
curl -s "https://osuwon-footing.ace-won.workers.dev/footing?organisation=Woolworths"
```

Drawn on a page: https://ace-coderr.github.io/osuwon/map/?company=Woolworths. A simulated outage, and a saved look-back that shows its own miss:

```bash
curl -s "https://osuwon-footing.ace-won.workers.dev/footing?domains=seek.com.au,bunnings.com.au&provider=AWS%20Sydney&duration=24h"
curl -s "https://osuwon-footing.ace-won.workers.dev/footing?incident=bazaarvoice-2026-11"
```

## When it refuses

```bash
curl -s "https://osuwon-footing.ace-won.workers.dev/footing?name=example.com&record_type=SPF"
```

`HTTP 400` `{"error": {"code": "invalid_input", "message": "record_type must be one of A, NS, CNAME, SOA, PTR, MX, TXT, AAAA, SRV, CAA, NAPTR, DS, SSHFP, DNSKEY, TLSA, SVCB, HTTPS", "retryable": false}}`

## What it adds to the Intent

Besides the DNS answer, it says which providers several organisations share, simulates an outage of one, and follows supplier links up to three steps, each with the quoted public source. No other active miner on this Intent describes any of these (published descriptions read 26 December).

## Sources and licences

- Public DNS, through Cloudflare's 1.1.1.1 resolver: Records as their owners publish them; no data licence published by the resolver
- Supplier statements and annual reports: A short quotation from each, credited by its link
- AusTender contract notices, Department of Finance: CC BY 3.0 AU
- AWS and Cloudflare published IP address ranges: Published by each for identifying its addresses; only a compact dated copy is kept

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- A dependency is possible exposure, not evidence of an attack, outage or loss.
- Public DNS shows only part of what an organisation uses.
- A simulated outage is not a forecast.
- A site behind a CDN can run anywhere, including in the region asked about, so "none found" is not "safe". Azure and Google addresses are not identified.
- The list of disclosed links is small: a missing link does not mean no dependency.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-footing/test/*.test.ts
```

44 of 44 tests passed on 26 December 2026. They run without any account or network key.

- [footing.md](../../evidence/footing.md): how it was checked, including the misses
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-footing
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner. `index.ts` takes the request; the work is in `dns.ts`, `impact.ts`, `logic.ts`, `operates.ts`, `outage.ts`, `providers.ts`, `ranges.ts`, `rewind.ts`
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file registered with Telegraph. The node holds its hash, so it is not edited
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all thirteen
- [packages/feeds](../../packages/feeds): the public lists and DNS reading it shares with other miners

All thirteen miners: [the repository](../../README.md).
