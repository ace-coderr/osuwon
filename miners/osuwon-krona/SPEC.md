# osuwon-krona

**Intent:** `FX_NOW_SEK` (deterministic, comparator 2: numeric, 50 basis points). Request: `currency` (`SEK`, `USD/SEK` or `SEK/USD`).
Scored response field: `rate`, always Swedish kronor per US dollar. No language model, no key.

## Method
- **Primary:** the Riksbank's latest daily fixing of USD/SEK (series `SEKUSDPMI`), passed through unchanged.
- **Check:** the ECB's euro reference rates, SEK per euro divided by US dollars per euro. Computed here.
- `agree` is true when the two are within 0.5%, the tolerance the Intent scores to. With one bank missing the other answers and `verdict` is `unchecked`.
- An hourly schedule reads both and writes them to KV only when a rate or its date has changed (about twice a day, to stay
  inside the free KV writes). A request uses its instance's copy, or asks the banks itself when that is over 3 hours old. After any attempt
  the banks are left alone for 10 minutes (the Riksbank allows 5 calls a minute without a key, from addresses Cloudflare Workers share).
- A rate dated more than 10 days ago is not served (503).

## Answer
`result`: `rate`, `pair`, `inverse_rate`, `rate_date`, `primary`, `riksbank`, `ecb`, `difference_percent`, `agree`, `verdict`, `reason`.

## Sources and terms (read 2026-12-22)
| Source | What the terms say | Conditions met |
|---|---|---|
| Sveriges Riksbank, [SWEA API](https://www.riksbank.se/en-gb/statistics/interest-rates-and-exchange-rates/retrieving-interest-rates-and-exchange-rates-via-api/faq--the-api-for-interest-rates-and-exchange-rates/) | free, data may be adapted and used without permission; rates are indicative, not for transactions; do not name the Riksbank as source of figures you processed yourself | its figure is unchanged; calculated figures are called ours; the answer says not for transactions |
| European Central Bank, [reference rates](https://www.ecb.europa.eu/services/disclaimer/html/index.en.html) | free use with the source cited; if sold, say it is free at the ECB site; state changes | cited; the answer and the miner description say it is free at ecb.europa.eu; the cross rate is called a calculation |

## Limits
- Once-a-day reference rates on banking days, not a live market price. Weekends and holidays return the last one with its date.
- The two banks fix at different times of day.
- Only the Swedish krona against the US dollar.
