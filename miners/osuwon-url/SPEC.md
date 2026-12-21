# osuwon-url

**Intent:** `URL_SCAN_VERDICT` (hybrid, comparator 3: boolean exact match, no tolerance). Request: `url`.
Scored response field: `safe` (true/false). No language model, no key. The page is **never fetched**.

## Why it differs from the incumbent
The incumbent probed (`counterproof-url-scan`) combines URLhaus, phishunt, CERT Polska and Cloudflare's security DNS; URLhaus needs a key
and is not free for paid use (LICENSES.md). This Worker uses no URL-feed API. It judges a link from three things that need no key: DNS-level
blocking, the host's address on an aggregate of public blocklists, and rules on the link itself (EICAR test files, a deceptive name before the `@`).
Every check is returned with whether it ran, whether it flagged, and what it found.

## Sources
| Source | Used for | Licence (see LICENSES.md) |
|---|---|---|
| Cloudflare security resolver and plain resolver | host blocked as malware or phishing; the addresses a name resolves to; does the name exist | Cloudflare website and online services terms. **No separate data licence**; a public resolver used one lookup a question, nothing stored |
| IPsum `levels/2.txt`, `levels/3.txt` | is the host's address on source blocklists | The Unlicense for the file; the 30+ lists behind it keep their own terms. Answers say "at least N" |
| Rules on the link | EICAR file names, userinfo before `@` | self-written; the EICAR names come from eicar.org's published test files |

## Method (`safe` is false when any of these holds)
1. The path ends in an EICAR test file name (`eicar.com`, `eicar.com.txt`, `eicar_com.zip`, `eicarcom2.zip`).
2. A deceptive name sits before the `@` (`http://paypal.com@example.net/`): the userinfo looks like a domain or a URL, so the real host is not the one shown.
3. Cloudflare's security resolver blocks the host (answers only 0.0.0.0 while the plain resolver resolves it).
4. The host is an IPv4 address typed in the link and IPsum lists it on at least 2 source blocklists.
5. The host is a name and a resolved address is on at least 3 IPsum source blocklists (a stricter bar, because an address is shared by many names).

Notes only, never decisive: punycode in the host, plain `http`, a scheme added because none was given. A host that does not exist in DNS gives
`safe: true` with that said, because nothing can be visited. Private and reserved address literals are `safe: true` and say so. IPv6 hosts, and schemes other than http and https, are a typed 422.
Empty or unparseable input is 400, input over 4,000 characters is 413.

## Answer
`result`: `safe`, `verdict` (`safe` or `unsafe`), `url`, `host`, `reason`, `checks` (each `check`, `ran`, `flagged`, `detail`), `notes`.

## Lists
The IPsum table is kept in KV as in osuwon-threat (sorted address table, binary search). **The Worker only reads it.** The hourly GitHub Actions
workflow (`.github/workflows/refresh-feeds.yml`) writes it. A failed or short download keeps the old copy; `/health` shows its age; an answer from a list
over 72 hours old says so; a missing list is a labelled 503.

## Limits
- "Safe" means no check found a problem. It is not a guarantee: a page that is not on a blocklist, not blocked by Cloudflare and not an EICAR link passes, however bad its content.
- Cloudflare's resolver blocks by its own policy; its terms are a website's terms, not a data licence (LICENSES.md).
- If the resolver is unreachable the answer is a labelled retryable 503 (not a silent pass), except for a typed IP, which needs no resolver.
- 120 requests a minute per IP; 12 s deadline (504).
- Request CPU is measured live: see evidence/phase3.md.
