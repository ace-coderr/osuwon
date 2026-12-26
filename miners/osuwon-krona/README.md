# Osuwon Krona

Gives the US dollar to Swedish krona rate the Riksbank last published, checked against the European Central Bank.

- **Intent:** `FX_NOW_SEK`
- **Telegraph registration:** 6897, live, approved 23 December after passing its 1 graded question (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/6897))
- **Live endpoint:** `https://osuwon-krona.ace-won.workers.dev/krona`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/krona/

## Try it

```bash
curl -s "https://osuwon-krona.ace-won.workers.dev/krona?currency=SEK"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "rate": 10.51086,
  "rate_date": "2026-12-23",
  "ecb": {
    "rate": 10.50771,
    "date": "2026-12-24",
    "usd_per_eur": 1.0695,
    "sek_per_eur": 11.238
  },
  "agree": true,
  "reason": "1 US dollar is 10.51086 Swedish kronor (Riksbank fixing of 2026-12-23). The ECB reference rates of 2026-12-24 give 10.50771, 0.03% apart."
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-krona.ace-won.workers.dev/krona?currency=EUR"
```

`HTTP 400` `{"error": {"code": "invalid_input", "message": "only the Swedish krona is served: send SEK, USD/SEK or SEK/USD", "retryable": false}}`

## What it adds to the Intent

Other miners here already read the Riksbank series, at least one of them beside the ECB. This one returns both figures with their own dates, the gap between them and whether they agree. It is mostly alternative supply.

## Sources and licences

- Sveriges Riksbank, SWEA API: Free to use and adapt; rates are indicative, not for transactions
- European Central Bank reference rates: Free use with the ECB named; free of charge at ecb.europa.eu

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Once-a-day rates from banking days, not a live market price. Not for transactions.
- Only the Swedish krona against the US dollar.
- The two banks fix at different times of day, so a small gap is normal.
- ECB reference rates are free of charge at ecb.europa.eu.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-krona/test/*.test.ts
```

7 of 7 tests passed on 26 December 2026. They run without any account or network key.

- [cert-krona.md](../../evidence/cert-krona.md): checks before registration
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-krona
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
