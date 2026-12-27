# osuwon-forecast

Intent `WEATHER_FORECAST_GENERAL`: the high, low and rain for a place over the next hours.

## Request
| Field | Type | Meaning |
|---|---|---|
| `location` | string, required | a city or town, `latitude,longitude`, or a question that names one |
| `window_hours` | integer 1 to 240, default 24 | how far ahead, counted from the current UTC hour |

## Answer
`answer` (one sentence; a question about rain or an umbrella is answered first), then the Intent's fields: `location`, `when`,
`temp_max_c`, `temp_min_c`, `precipitation_probability_pct`, `condition`; and `precipitation_mm`, `window_hours`, `place`.

## Method
- MET Norway Locationforecast 2.0 `complete`, the hours of the window. The high and low include the 6-hour blocks' own high and low
  where the hours thin out.
- `precipitation_probability_pct` is the highest chance MET Norway gives in the window, or `null` where it gives none (outside the
  Nordic region).
- `condition` is rain, snow or sleet when at least 1 mm is forecast, otherwise the commonest sky.
- Forecasts are kept 30 minutes for Nordic places and 3 hours elsewhere, or to their `Expires` time if later, then asked for
  with `If-Modified-Since`, as MET Norway asks. Coordinates are cut to 4 decimals.

## Sources
MET Norway; Photon place search over OpenStreetMap. Terms in [LICENSES.md](../../LICENSES.md).

## Limits
30 requests a minute. 2 KB a request. No language model. A model forecast, not a station reading.
