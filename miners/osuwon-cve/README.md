# Osuwon CVE

Gives a vulnerability's published severity score, who set it, and whether it is known to be exploited.

- **Intent:** `CVE_LOOKUP_CVSS`
- **Telegraph registration:** 6665, live, approved 25 December after passing its 1 graded question (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/6665))
- **Live endpoint:** `https://osuwon-cve.ace-won.workers.dev/cve/score`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/cve/

Before that the node rejected it four times, on 21 and 22 December ([what changed](../../evidence/cve-6665-flat-25dec.md)).

## Try it

```bash
curl -s "https://osuwon-cve.ace-won.workers.dev/cve/score?cve_id=CVE-2018-13379"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "cvss_score": 9.8,
  "severity": "CRITICAL",
  "cvss_version": "CVSS v3.1 from NVD"
}
```

The full answer also has `description`, `published`, `references`, `sources`, `limits` and `sha256`.

## When it refuses

```bash
curl -s "https://osuwon-cve.ace-won.workers.dev/cve/score?cve_id=CVE-24-1"
```

`HTTP 400` `{"error": {"code": "invalid_input", "message": "cve_id must be a CVE identifier such as CVE-2024-3094", "retryable": false}}`

## What it adds to the Intent

Its scores are the NVD's, as other NVD-based miners give them; the two approved miners we asked returned the same numbers. What it adds is who set the score, why there is none when there is none, and on a second path CISA known-exploited status, EPSS and the vector.

## Sources and licences

- NVD CVE API 2.0: NVD API terms. This product uses the NVD API but is not endorsed or certified by the NVD.
- CISA Known Exploited Vulnerabilities: CC0-1.0
- FIRST EPSS: Free to use with attribution
- OSV, GitHub Advisory records: CC-BY-4.0

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- A CVE with no published score returns nothing, never an estimate.
- One identifier per request.
- Complete answers are kept for 6 hours, so a very recent change may lag.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-cve/test/*.test.ts
```

26 of 26 tests passed on 26 December 2026. They run without any account or network key.

- [cve-6665-flat-25dec.md](../../evidence/cve-6665-flat-25dec.md): what was rejected, what changed, 30 identifiers against NVD
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-cve
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner. `index.ts` takes the request; the work is in `cache.ts`, `calllog.ts`, `flat.ts`, `kev-snapshot.ts`, `logic.ts`, `nvd.ts`
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file registered with Telegraph. The node holds its hash, so it is not edited
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all thirteen

All thirteen miners: [the repository](../../README.md).
