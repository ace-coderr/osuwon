# osuwon-sensor

Intent `SENSOR_TELEMETRY_VERIFY_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `sensor` | string, required | Station id: NWS such as KJFK, NDBC buoy such as 44013, USGS gauge such as 01646500. |
| `metric` | string, required | temperature, water temperature, humidity, wind speed, pressure, wave height, discharge, gage height and the like. |

## Answer
`answer`, then the Intent's fields `sensor`, `metric`, `value`, `unit`, `observed_at`; and `station_name`, `age_minutes`.

## Method
The station id decides the network: four characters for a weather station, five for a buoy, eight or more digits for a USGS gauge. The newest observation that has the measurement is given in the network's own unit, pressure in hPa. A USGS gauge is asked of both of the USGS's services at once and the first reading either gives is used.

## Limits
40 requests a minute. 2 KB a request. No language model. Not yet quality controlled by the source. Older than 48 hours is not given as current. Three US networks; no private or home sensors. No second source is compared: the station is the record.
