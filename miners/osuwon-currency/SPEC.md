# osuwon-currency

Intent `CURRENCY_EXCHANGE_CONVERT`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `from_currency` | string, required | Currency to convert from: a code such as USD, or a name. |
| `to_currency` | string, required | Currency to convert into: a code such as EUR, or a name. |
| `amount` | number, optional | Amount in the source currency; 1 when left out. |
| `date` | string, optional | A past day, YYYY-MM-DD; the latest rate when left out. |

## Answer
`answer`, then the Intent's fields `converted_amount`, `from_currency`, `to_currency`, `rate`, `rate_date`; and `amount`, `rate_source`, `check_converted_amount`, `check_difference_pct`, `data_retrieved_at`.

## Method
Currencies are read from codes, names, symbols and countries. Where the ECB quotes both, the rate is the cross of its euro reference rates on its last publishing day up to the date, and NBP's cross is given beside it with the difference. Otherwise it is the cross of NBP's mid rates against the złoty: table A (daily) or, for about 110 further currencies, table B (weekly, on Wednesdays). `converted_amount` is the amount times the rate, our calculation, to four decimals.

## Limits
40 requests a minute. 2 KB a request. No language model. Reference rates, not dealing rates: no fee or margin. Table B currencies, the naira, cedi and shilling among them, can be up to a week old. An official rate can differ widely from a parallel market's. No cryptocurrency or metal.
