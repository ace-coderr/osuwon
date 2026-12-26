# Osuwon Currency

Converts an amount between two currencies at a central bank's published rate, with the rate and its date.

- **Intent:** `CURRENCY_EXCHANGE_CONVERT`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-currency.ace-won.workers.dev/currency`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/currency/

## Try it

```bash
curl -s "https://osuwon-currency.ace-won.workers.dev/currency?from_currency=USD&to_currency=NGN&amount=100"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "100 USD = 139,824.97 NGN, at 1 USD = 1,398.25 NGN, our calculation from the mid rates of Narodowy Bank Polski (nbp.pl), weekly table B of 2026-12-23. 2026-12-23 is the last rate published up to 2026-12-26. A reference rate, not a dealing rate.",
  "converted_amount": 139824.9748,
  "amount": 100,
  "from_currency": "USD",
  "to_currency": "NGN",
  "rate": 1398.249748,
  "rate_date": "2026-12-23",
  "rate_source": "Narodowy Bank Polski (nbp.pl), table B",
  "check_converted_amount": null,
  "check_difference_pct": null,
  "data_retrieved_at": "2026-12-26T20:26:57Z"
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-currency.ace-won.workers.dev/currency?from_currency=gold&to_currency=USD"
```

Answers `HTTP 200` with `converted_amount: null` and why: not a currency either bank publishes, a date in the future, an unreadable amount, or a bare "peso".

## What it adds to the Intent

The live Intent is `CURRENCY_EXCHANGE_CONVERT` (the name `CURRENCY_EXCHANGE_CONVERT_GENERAL` has no miners and no format on the node). Many miners serve it; we did not call them. Against our own Krona miner, which serves one pair, this takes any pair of about 150 currencies, any amount and past dates.

## Sources and licences

- [European Central Bank data portal](https://data.ecb.europa.eu/), euro reference rates: free use with the source cited
- [Narodowy Bank Polski (nbp.pl)](https://api.nbp.pl/), tables A and B: re-use with the source and the data's date stated, and changes noted

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Reference rates, not dealing rates: no fee or margin.
- Table B currencies, the naira, cedi and shilling among them, can be up to a week old.
- An official rate can differ widely from a parallel market's.
- No cryptocurrency or metal.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-currency/test/*.test.ts
```

3 of 3 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 20 of 20; new cases 11 of 12 ("Seychelles rupee" was not read), 12 of 12 after the fix, which also corrected four names read as the wrong currency. The check works the rate out from the banks' own pages, not from another publisher. Results: [evidence/b3](../../evidence/b3.md)
- [Cases](../../tools/unseen-f/) and [the scorer](../../tools/unseen-f/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-currency
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file to register with Telegraph
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all miners

All miners: [the repository](../../README.md).
