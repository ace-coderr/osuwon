# osuwon-mailguard

**Intent:** `EMAIL_SECURITY_GENERAL` (judgment). Request: `domain` (or an address at it), `record_type` (MX when left out); optional `selector`.
Scored response field: `lookup_ok`, true when the lookup of that type returns DNS status NOERROR. No language model, no key.
`SPF` and `DMARC` are accepted as types too: each is a TXT lookup, at the domain or at `_dmarc.` under it.

## Method
- One DNS-over-HTTPS lookup each for the asked type, TXT, MX and `_dmarc`; the parent's DMARC record is read for a subdomain without one.
- SPF (RFC 7208): the record and its `all` term. DMARC (RFC 7489): `p`, `sp`, `pct`, `rua`. MX, with a null MX (RFC 7505) reported as such.
- `protection`: `enforced` (quarantine or reject in full, with SPF not `+all`), `partial`, `none`; null when the domain does not exist.
- DKIM is checked only when a selector is sent; without one nothing is said either way.
- A lookup the resolver could not complete is an error, never "no records".

## Sources and terms
Public DNS records, asked of Cloudflare's 1.1.1.1 resolver over HTTPS, as footing does.

## Limits
- SPF includes and redirects are not followed.
- What a policy asks is not what every receiver does; no message is examined.
- A parent domain is found from a short list of shared suffixes, not the whole public suffix list.
