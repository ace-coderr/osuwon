# osuwon-threat

**Intent:** `THREAT_INTELLIGENCE_INDICATOR` (hybrid, comparator 3: boolean exact match, no tolerance). Request: `indicator`.
Scored response field: `malicious` (true/false). No language model, no key.

## Why it differs from the incumbent
Checked 2026-12-21 with paid asks (see evidence/phase3.md): `zk-threat-verdict` answers from Spamhaus DROP and Feodo only, and it
returned **185.220.101.4 as not malicious**, which is one of the four fixed scoring questions. This Worker reads the IPsum aggregate
(addresses on at least 2 of more than 30 blocklists), which lists it, and it names the source and the count in every answer.
Each answer carries `evidence`, one entry per source with what it found, and a plain-language `reason`.

## Sources
| Source | Used for | Licence (see LICENSES.md) |
|---|---|---|
| IPsum `levels/2.txt`, `levels/3.txt` | IPv4: on at least 2, or at least 3, source blocklists | The Unlicense for the file; the 30+ lists behind it keep their own terms. Answers say "at least N source blocklists" and never republish the list |
| Tor Project bulk exit list | IPv4: is it a current Tor exit relay (context only) | CC0 declaration on Tor Metrics; the list endpoint states none |
| Cloudflare security resolver (`security.cloudflare-dns.com`) | domain, and the host of a URL: does the resolver block it as malware or phishing | Cloudflare website and online services terms. **No separate data licence exists**; this is a public resolver and is used as one, one lookup a question, nothing stored |
| Cloudflare plain resolver (`cloudflare-dns.com`) | tells a blocked name from one that does not exist | same |
| CIRCL hashlookup | file hash: has CIRCL's record a malicious flag | CC-BY, credited in `sources` |
| CISA Known Exploited Vulnerabilities | CVE: is it in the catalog | CC0-1.0 |

## Method (what makes `malicious` true)
| Indicator | `malicious` is true when |
|---|---|
| IPv4 address | IPsum lists it on at least 2 source blocklists. Being a Tor exit never decides alone. Private, loopback and reserved addresses return false and say so |
| Domain (or the host of a URL; defanged `hxxp`, `[.]` is undone) | Cloudflare's security resolver answers only 0.0.0.0 while the plain resolver resolves it. A name that does not exist is false and says it does not exist |
| File hash (MD5, SHA-1, SHA-256) | CIRCL hashlookup has the hash with a `KnownMalicious` flag. A known file with no flag, and an unknown hash, are false and say which |
| CVE identifier | it is in the CISA KEV catalog (the answer gives the date added, vendor and product) |

Not covered, answered with a typed 422 `unsupported_indicator` rather than guessed: IPv6 addresses, named actors ("APT29"), anything else.
Empty input is a 400, an input longer than 2,000 characters a 413.

## Answer
`result`: `malicious`, `verdict` (`malicious` or `not_listed`), `indicator`, `indicator_type`, `reason`, `evidence` (each with
`source`, `checked`, `listed`, `detail`), and `note` where the input was cleaned. The envelope carries `sources` and a sha256 over the result.

## Lists
Kept in KV as indexed tables: IPsum and Tor as sorted address tables (5 bytes an address, binary search), KEV as one row per CVE,
plus a metadata record with each list's fetch time, size and SHA-256. **The Worker only reads them.** A GitHub Actions workflow
(`.github/workflows/refresh-feeds.yml`, hourly, `tools/feeds/refresh.mjs`) downloads the three public lists, builds the indexed forms with
the same code and writes them to KV through the Cloudflare API; a list whose download fails or comes back too small keeps its old copy.
`/health` shows each list's age; an answer from a list more than 72 hours old says so in `limits`. A question's lookups have 4.5 seconds together. If the source that decides it is missing, fails or does not answer in time, the answer is `malicious: null` with verdict `not_checked`, names what was not checked, and says it is not a finding that the indicator is safe. It is never a guess.

## Limits
- IPsum is a *consensus* of public blocklists. A new threat is not on it yet, and a benign address that once hosted abuse can be.
  A `false` here means "not on at least 2 blocklists", which is how the Intent's question ("reported as malicious in public feeds") is read.
- The answer for 185.220.101.4 follows the feed: if IPsum stops listing it on at least 2 lists, the answer changes with it.
- Cloudflare's resolver blocks by its own policy and its terms are a website's terms, not a data licence (LICENSES.md).
- 120 requests a minute per IP; each upstream call has a timeout and the whole answer has a 12 s deadline (504 if exceeded).
- Request CPU is measured live: see evidence/phase3.md. The list refresh runs outside the Worker.
