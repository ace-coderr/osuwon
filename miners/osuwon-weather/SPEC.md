# osuwon-weather

Intent `WEATHER_FORECAST_VERIFY_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `location` | string, required | A town or city, or a latitude and longitude. |
| `date` | string, required | A past day, e.g. 2026-07-04 or July 4, 2026. |

## Answer
`answer`, then the Intent's fields `location`, `date`, `temp_max_c`, `temp_min_c`, `precipitation_mm`, `condition`; and `station_id`, `station_name`, `station_distance_km`, `station_source_flag`, `place`.

## Method
The place is found with Photon. NOAA's search service lists the stations near it, first within about 25 km and then 80 km. A US airport station (ids beginning USW), which records midnight to midnight, is taken first where one is near; then any other station but a volunteer one, nearest first. A US volunteer station (USC) is mostly read in the morning, so its value is often the day before's: it is used only where no airport station is at work within range, and the answer says so. Where one is but has not reported the day, no figure is given. A value NOAA marked as failing its quality check, or taken from ECA&D (source mark E), is not used. The date may be written 2026-07-04, 2026/7/4 or July 4, 2026; 07/04/2026 is refused, as it could be either of two days. `condition` says only whether the station recorded precipitation.

## Limits
30 requests a minute. 2 KB a request. No language model. One station's value, which can differ from the exact spot. Recorded values only; a day not yet reported has no figure, and airport stations report days to weeks late. ECA&D values, much of Europe's, are not used: their terms allow non-commercial use only. A station's day runs on its own observing schedule. No second source is compared: NOAA's record is the one read.
