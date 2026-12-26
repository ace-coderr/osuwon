# osuwon-weather

Intent `WEATHER_FORECAST_VERIFY_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `location` | string, required | A town or city, or a latitude and longitude. |
| `date` | string, required | A past day, e.g. 2026-07-04 or July 4, 2026. |

## Answer
`answer`, then the Intent's fields `location`, `date`, `temp_max_c`, `temp_min_c`, `precipitation_mm`, `condition`; and `station_id`, `station_name`, `station_distance_km`, `station_source_flag`, `station_source`, `place`.

## Method
The place is found with Photon. Two records take turns. NOAA's daily record within about 25 km is used first: a US airport station where one is near, else the nearest station with a usable high. Where it has none, the day's weather reports of the nearest three airports within 40 km are read from the Iowa Environmental Mesonet, and the nearest with reports in at least 8 hours of the local day, 2 of them from 11:00 to 16:59, gives its highest; then NOAA up to 80 km, then airports up to 80 km. A single highest report more than 6 °C above every other hour is taken for a faulty one. A US volunteer station, mostly read in the morning, comes last and the answer says so. Not used from NOAA: values that failed its quality check, ECA&D's (mark E) and, outside the United States, its summaries of synoptic messages (marks S and 2). The date may be written 2026-07-04, 2026/7/4 or July 4, 2026; 07/04/2026 is refused, as it could be either of two days. `condition` says only whether a NOAA station recorded precipitation; airport reports give none.

## Limits
30 requests a minute. 2 KB a request. No language model. One station's value, which can differ from the exact spot. An airport figure is the highest report of the day: a peak between two reports can be a little higher. Where airport reports are thin, as at Lagos on some days, there is no figure. Days are the station's local days. Coverage of 40 cities at four ages: 157 of 160 ([table](../../evidence/b3/weather-coverage.md)).
