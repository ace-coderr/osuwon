# Osuwon Threat

Says whether an address, domain, file hash or CVE is reported as malicious, and by which public list.

- **Intent:** `THREAT_INTELLIGENCE_INDICATOR`
- **Telegraph registration:** 6719, live, approved 21 December after passing its 1 graded question (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/6719))
- **Live endpoint:** `https://osuwon-threat.ace-won.workers.dev/threat`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/threat/

## Try it

```bash
curl -s "https://osuwon-threat.ace-won.workers.dev/threat?indicator=185.220.101.4"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "malicious": true,
  "verdict": "malicious",
  "indicator_type": "ipv4",
  "reason": "185.220.101.4 is reported by at least 2 independent blocklists aggregated by IPsum and is a current Tor exit relay."
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-threat.ace-won.workers.dev/threat?indicator=2001%3Adb8%3A%3A1"
```

`HTTP 422` `{"error": {"code": "unsupported_indicator", "message": "IPv6 addresses are not covered: no keyless, licensed IPv6 feed is used", "retryable": false}}`

## What it adds to the Intent

Several miners on this Intent read public threat feeds, and some describe more of them than we use. This one gives one answer shape for an IP address, domain, URL, file hash or CVE, names each source with what it found, and refuses what it does not cover. It is mostly alternative supply.

## Sources and licences

- IPsum, levels 2 and 3: The Unlicense for the file; the lists behind it keep their own terms
- Tor Project bulk exit list: CC0 on Tor Metrics; the list itself states none
- Cloudflare security resolver: Cloudflare's website terms; no data licence is published
- CIRCL hashlookup: CC-BY
- CISA Known Exploited Vulnerabilities: CC0-1.0

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- “Not malicious” means our sources do not report it; for an address, that it is on fewer than two of IPsum's lists. New threats may not be listed yet.
- IPv6 addresses and named threat groups are refused, not guessed.
- Being a Tor exit is reported as context and never decides the answer.
- The lists are due to be refreshed hourly, but the job often runs hours late. Each answer gives the date of the list it used.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-threat/test/*.test.ts
```

13 of 13 tests passed on 26 December 2026. They run without any account or network key.

- [phase3.md](../../evidence/phase3.md): how the sources were chosen
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
node tools/feeds/seed.mjs threat --local   # fills the local copy of the blocklists
cd miners/osuwon-threat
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
