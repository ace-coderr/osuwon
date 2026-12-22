# Phase 4: candidates for more miners (2026-12-22, proposal only, nothing built)

Rules: no Workers AI, keyless sources whose terms allow paid use, under 10 ms CPU, a published schema and a fixed question set,
`input_schema` and `output_schema` from day one, and a real method difference from incumbents.

## The pool is small
The node publishes each Intent's class and fixed questions at `GET /engine/v1/intents/<id>`. Of 136 Intents, 124 are `judgment`
(no fixed question set), 8 `deterministic` and 4 `hybrid`. We already hold three of those 12 (CVE, threat, URL). Nine are open.

**No open one has both a weak leader and a new method.** Two candidates are worth building; the next two are close to what exists.

## Ranked

| Rank | Intent | Miners, leader | Fixed questions and match | Our method | Difference from incumbents | Source terms | Call |
|---|---|---|---|---|---|---|---|
| 1 | SSL_VERIFICATION_CERT | 41, not ranked | google.com, github.com, expired and self-signed badssl.com; exact yes/no | Cloudflare's own certificate check on a live request: a page back means valid, status 526 means invalid, anything else is reported as unknown | **Thin.** `0-netwire-ssl` already does this. Others do a Node handshake or read Certificate Transparency or SSL Labs | No data source | **GO**, knowing the difference is thin |
| 2 | FX_NOW_SEK | 41, not ranked | SEK; within 0.5% | The Riksbank's own daily fix, checked against the ECB, with the gap between them stated | **Moderate.** One incumbent passes through the Riksbank API; most use Frankfurter (ECB) | Riksbank: commercial use allowed, no permission needed, 5 calls a minute and 1,000 a day without a key. ECB: cite it and say it is free there | **GO** |
| 3 | FX_NOW_CAD | 41, not ranked | CAD; within 0.5% | Bank of Canada daily rate, checked against the ECB | **Weak.** Six incumbents mention the Bank of Canada; and it shares its code with rank 2 | Bank of Canada: paid services allowed if buyers are told the data is free on its site | Only with rank 2, and it is near its twin |
| 4 | WEATHER_CHECK_TEMPERATURE | 46, `aegis-pulse-miner` 0.9625 | London, Karachi, Tokyo; comparator 1, tolerance 20 at scale 10 (read as ±2 °C, not verified) | MET Norway forecast, with the airport observation (METAR) beside it and any disagreement flagged | **Weak.** `0-wxmix-metno` uses MET Norway; four mention METAR | MET Norway: CC BY 4.0, asks for an identifying User-Agent. NWS: public domain | Not recommended |

## Not proposed
| Intent | Why |
|---|---|
| FX_NOW_EUR, CURRENCY_EXCHANGE_CONVERT | Several miners tie at 1.0, many of them on ECB rates: nothing to add |
| CRYPTO_PRICE_USD | 81 miners, leader 0.966. Exchange APIs were not cleared for paid use; an on-chain oracle through a public RPC may need written consent (LICENSES.md, PublicNode) |
| STOCK_PRICE_US_EQUITY | No keyless source found whose terms allow selling share prices |
| MALWARE_DETECTION_HASH | As in phase 3: no second independent keyless source |

## Paid probes: 8 asks, 7 billed, $0.07 of the $0.15 cap

| # | Miner | Asked | Answer | Check | receipt_hash |
|---|---|---|---|---|---|
| P1 | 0-netwire-ssl | expired.badssl.com | invalid | right; its text says it used the Cloudflare verifier | `0x8c54bd5f4e863fac7615a39e4e05371e531a09235cfd0b36616655bd340678c2` |
| P2 | bc-s2p2-ssl-crtsh | self-signed.badssl.com | error 502, handshake timed out | failed a fixed question | none (not billed) |
| P3 | 0-verifywire-fx-now | USD/SEK | 10.5039 | ECB 10.5039, Riksbank 10.50388 (both 21 Dec) | `0x615e2643ee26620272f80a6056ce3a9af832843c3c72e910a4d314389078ae29` |
| P4 | webin-fx-consensus | USD/CAD | 1.439929 | ECB 1.4412, Bank of Canada 1.4394 | `0x74cb07126ca580ab90588292e371b1c7321346b196475024e2d4694b4318cd08` |
| P5 | aegis-pulse-miner | London °C | 6.55 | MET Norway 6.3, METAR 7 | `0xfb92b71cf304c637f1c755804a40118eab58e69f146f1d41b2498d72e6e7eb53` |
| P6 | 0-wxmix-metno | Karachi °C | 24.8 | MET Norway 24.8, METAR 25 | `0x4dc53328401a48927a62fe909232112bf190979ea9f43d3f0e4cbaaec6f9f20b` |
| P7 | 0-sslmix-handshake | self-signed.badssl.com | invalid | right | `0xaa61b8c99b6e3363e2d76506919f6c5a8998997329cfd5587f43983b2ba8b057` |
| P8 | aegis-pulse-miner | Tokyo °C | 5.2 | the mean of two models; METAR said 8 | `0xd091c4972d567b280f69e8d8eecc8ccecb5d970a0ba824c64e22f44846e473f3` |

## The SSL check, tried in a Worker preview (`wrangler dev --remote`, nothing deployed)
| Host | `fetch` status |
|---|---|
| google.com, github.com, cloudflare.com | 204, 200, 301 |
| expired, self-signed, wrong.host, untrusted-root (badssl.com) | 526 each |

A raw TLS socket (`cloudflare:sockets`) failed for the bad hosts and for cloudflare.com with the same proxy message, so it cannot tell them apart.
A Worker does not see the certificate, so the answer cannot say why one is invalid or when it expires.
