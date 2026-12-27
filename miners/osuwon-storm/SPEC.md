# osuwon-storm

Intent `STORM_ALERT_GENERAL`: a storm risk from 0 to 1 for a place over the next hours.

## Request
| Field | Type | Meaning |
|---|---|---|
| `location` | string, required | a city or town, `latitude,longitude`, or a question that names one |
| `window_hours` | integer 1 to 240, default 24 | how far ahead, counted from the current UTC hour |

## Answer
`answer` (one sentence that says the level and why), then the Intent's fields: `location`, `risk_score` (0 to 1), `risk_level`
(`LOW`, `MODERATE`, `HIGH`, `SEVERE`), `peak_gust_kmh`, `precipitation_mm` (total over the window), `window`; and `place`,
`components`, `official_alerts`, `sources`, `limits`.

A value the sources do not give is `null`, and the answer says so. MET Norway gives gusts and thunder probability only in the
Nordic region, so `peak_gust_kmh` is `null` elsewhere. No point can be given for a whole country or an unknown name: the score is
then `null`.

## Scoring rule (published before any test was run)
Each part is between 0 and 1, found by straight lines between the points given.

| Part | Measured over the window | 0.25 | 0.5 | 0.75 | 1 |
|---|---|---|---|---|---|
| wind | highest forecast sustained wind at 10 m, km/h (Beaufort 8, 10, 12) | 39 | 62 | 89 | 118 |
| gust, where given | highest forecast gust, km/h | 60 | 90 | 120 | 160 |
| rain | largest total in any 24 hours of it, mm (the whole window if shorter) | 20 | 50 | 100 | 200 |

- thunder, where given: half the highest probability of thunder (100% is 0.5).
- official alerts, in the United States: the highest of the US National Weather Service's storm, wind, flood, winter and tropical
  alerts that overlap the window. Severity Extreme 0.9, Severe 0.75, Moderate 0.5, Minor or Unknown 0.25. A Watch counts at most 0.6.

`risk_score` is the **largest** part, to 4 decimals. `risk_level`: below 0.25 `LOW`, below 0.5 `MODERATE`, below 0.75 `HIGH`,
otherwise `SEVERE`. It is our rule over public forecasts, not an official warning.

## Sources
MET Norway Locationforecast 2.0 `complete`, asked as its [terms](https://api.met.no/doc/TermsOfService) ask (kept until due, then
`If-Modified-Since`; coordinates cut to 4 decimals); US National Weather Service active alerts; Photon place search over OpenStreetMap.
Terms in [LICENSES.md](../../LICENSES.md).

## Limits
30 requests a minute. 2 KB a request. No language model.
