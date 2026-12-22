# osuwon-cert

**Intent:** `SSL_VERIFICATION_CERT` (deterministic, comparator 3: boolean exact match). Request: `host`.
Scored response field: `certificate_valid`. No language model, no key, no third-party database.

## Method
Two looks at the host, both live and both on port 443.
1. **Trust.** A `HEAD` request through Cloudflare, not following redirects. Cloudflare refuses a certificate it does not trust with status 526.
   Any other ordinary status means the handshake succeeded. The other 52x statuses and 530 are no verdict.
2. **The certificate.** A Worker cannot see the certificate of its own requests, so the miner opens a plain TCP connection, sends a TLS 1.2
   ClientHello and reads up to the `Certificate` message, which TLS 1.2 sends unencrypted (`src/tls.ts`, `src/x509.ts`). No keys are exchanged.
   A silent server is read again beside the first try after 2 and 4 seconds; all reads give up at 8.5 seconds.

`certificate_valid` is false when the certificate is expired, not yet valid, for another name, self-signed or sent without its intermediate,
whatever Cloudflare said; or when Cloudflare refused it. If there is no verdict and nothing readable is wrong, the answer is a typed 422
(`host_unreachable`): nothing is guessed.

## Answer
`result`: `certificate_valid`, `verdict`, `host`, `reason_code` (`valid`, `expired`, `not_yet_valid`, `wrong_host`, `self_signed`,
`incomplete_chain`, `chain_expired`, `untrusted`, `unknown`), `reason`, `problems`, `certificate` (subject, issuer, `not_before`, `not_after`,
`days_to_expiry`, names, chain length) or `null` with `certificate_note`, and `checks`.

## Why not a Certificate Transparency source
Issuer and dates were to come from a keyless CT search. None found permits a paid service (read 2026-12-22):
| Source | What its terms say |
|---|---|
| crt.sh | Sectigo's [website terms](https://www.sectigo.com/terms-of-use) name crt.sh: personal, non-commercial use only, no automated access |
| SSLMate Cert Spotter | unauthenticated use is for personal or evaluation purposes only |
| MerkleMap | needs a paid key |
| Cloudflare Radar | needs an API token |

Reading the certificate from the server is also the better evidence: CT shows what was logged, not what is being served.

## Sources
The host's own TLS handshake, and Cloudflare's certificate verification of outbound requests (a platform check, not a data source).

## Limits
- Revocation is not checked.
- The certificate cannot be read from a server that accepts only TLS 1.3, or from a host behind Cloudflare (a Worker may not open a TCP
  connection to Cloudflare's addresses). The verdict still comes from Cloudflare's check; `certificate` is then `null` and says why.
- For a host behind Cloudflare, that check may not examine the certificate its visitors see.
- "Incomplete chain" is a strict reading: browsers often fetch the missing intermediate and accept such a server.
- A server that does not answer Cloudflare's network (www.gnu.org did not, on 2026-12-22) gets the 422.
- A slow server can leave the reason `unknown` although the verdict is right (seen once in 16 calls to the badssl.com test hosts).
