# osuwon-cert and osuwon-krona: checks before registration (2026-12-22)

Both were submitted for registration on 22 December (registrations 6896 and 6897; transactions `0x0b9dc75794d8d801816c0f8a573446df83af80b7cc3598b66616505fee63f44c` and `0x6161b09e314a72f575c337dde51ed41bf4d3a9aa03cd4ca073910acdb715fab1`). Everything below was checked before that, against the deployed Workers.

## Questions
| Set | File in `tools/node-check` | cert | krona |
|---|---|---|---|
| The node's fixed questions | `dec22-fixed` | 4/4 | 1/1 |
| First 10 unseen cases | `dec22` | **8/10** | 10/10 |
| Second 10 unseen cases, after a fix | `dec22b` | 10/10 | not needed |

The two cert misses in the first unseen set:
- `www.gnu.org` did not answer Cloudflare's network (three further tries, all the same). Unchanged: the miner answers 422 and guesses nothing.
- `incomplete-chain.badssl.com` was called valid because Cloudflare accepts it; OpenSSL refuses it. Fixed: a certificate sent alone, not
  self-signed, is now `incomplete_chain`. Because the first set was then no longer unseen, a second set was written before being run.

Expected values were set before each run: certificates from `openssl s_client`, the rate from api.frankfurter.dev.

## CPU time (ms), 30 requests a run, from `wrangler tail`
| Miner | Version measured | p50 | p95 | max | events seen |
|---|---|---|---|---|---|
| cert | before the second-read change and parser limits | 4 | 8 | 9 | 26 |
| cert | with the second read | 4 | 10 | 10 | 29 |
| cert | with the second read | 8 | 19 | 24 | 30 |
| cert | with the second read | 4 | 12 | 14 | 29 |
| cert | **deployed version** | 4 | **7** | **12** | 28 |
| krona | before the limits wording | 1 | 4 | 4 | 21 |
| krona | before the limits wording | 3 | 10 | 11 | 29 |
| krona | before the limits wording | 2 | 7 | 10 | 27 |
| krona | **deployed version** | 3 | **9** | **11** | 29 |

Runs in which the log stream did not connect (no events) are not listed. **The bar "p95 and max under 10 ms" is not met**: the deployed
versions pass on p95 and miss on max, mostly on the first requests after a deploy. All requests finished normally. The certificate parsing
itself takes 0.1 to 0.7 ms, measured locally; the rest is the platform.

## Audit
- `tools/audit/fuzz-tls.mjs`: 10,002 damaged or random server replies and certificates, none hung; slowest 8.3 ms.
- `tools/audit/live-cert-krona.mjs`: 31 hostile requests, all handled (one was repeated after the connection from the test machine dropped).
- Found and fixed: a server sending thousands of tiny records, or a certificate with tens of thousands of names, would have caused needless work.
- `npm test` 199 passed; `npm run typecheck` clean.

## YAML
Both carry `input_schema` and `output_schema`. Checked by `tools/yaml-check/check.mjs` against the node's Intent definitions.
