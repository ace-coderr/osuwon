# osuwon-almanac

**Intent:** `WEATHER_CHECK_TEMPERATURE` (deterministic, comparator 1: 20 basis points). Request: `location` (a place name, or `latitude,longitude`).
Scored response field: `temperature_c`. No language model, no key.

## Method
- A place name is looked up with Photon. It must match in full; "Paris, Texas" or "Paris, TX" must also lie in Texas. Cities, towns and villages come first,
  and other places of the name are listed in `other_places`. A city listed under another name (München, Köln) is found by asking again in local names.
- A country or state with no city of that name is not answered with a village that happens to share it.
- The temperature is MET Norway's forecast value for the hour nearest now, with that hour in `time` and `value_kind: "forecast model"`.
- Forecasts are kept as long as MET Norway asks (30 minutes in the Nordic region, 3 hours elsewhere, or to the `Expires`
  time if later, then asked for with `If-Modified-Since`) and place searches a day, so a repeated question asks nobody. A search that fails is tried once in another case.

## Sources and terms (read 2026-12-24)
| Source | What the terms say | Conditions met |
|---|---|---|
| [MET Norway Locationforecast 2.0](https://api.met.no/doc/TermsOfService) | CC BY 4.0 and NLOD 2.0; identify the application with a contact address or site; cache until expiry; at most 4 decimals; under 20 requests a second | User-Agent names the project's repository; answers kept until `Expires` or longer, then asked for with `If-Modified-Since`; coordinates cut to 4 decimals; MET Norway credited, with links to both licences |
| [Photon](https://photon.komoot.io/), over OpenStreetMap | free for fair use, no availability guarantee, throttled if used heavily; data ODbL | searches cached a day; OpenStreetMap contributors credited |

Nominatim was not used: its usage policy asks that the developer decide to use it knowing those terms, so it is left for the owner to choose.

## Limits
- A model value, not a station reading. The node's reference may come from other services and differ by more than its tolerance.
- Photon promises no availability; with it down, only coordinates can be answered.
