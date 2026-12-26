# osuwon-unemployment

Intent `MACRO_ECONOMIC_INDICATOR_GENERAL`, for one indicator: the unemployment rate.

## Request
| Field | Type | Meaning |
|---|---|---|
| `indicator` | string, required | `unemployment rate`; anything else is refused with 400 |
| `country` | string, required | a country or World Bank region by name or code, or a question that names one |
| `year` | integer 1960 to 2100, optional | the latest year when left out |

## Answer
`answer`, then the Intent's field `rate_pct` (percent of the total labour force); and `country`, `iso3`, `year_used`,
`year_asked`, `latest_year`.

## Method
The World Bank's series `SL.UEM.TOTL.ZS`. The year asked is used; when it has no figure, the nearest earlier year is used and
the answer says so. Where there is no earlier figure, `rate_pct` is `null`. When the Bank's API does not answer within 6
seconds, a copy of the series dated by the Bank's own update date is used and the answer says so
(`tools/unemployment/snapshot.mjs`).

## Limits
30 requests a minute. 2 KB a request. No language model. Modelled ILO estimates, not a country's own release.
