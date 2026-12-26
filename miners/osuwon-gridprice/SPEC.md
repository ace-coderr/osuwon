# osuwon-gridprice

Intent `GRID_POWER_PRICE_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `node_or_zone` | string, required | A CAISO pricing node or hub, e.g. NP15, SP15, PG&E or TH_NP15_GEN-APND. |
| `interval_start` | string, required | Start of the hour, e.g. 2026-12-20T18:00:00-08:00; a date gives the day's average. Read as UTC when no offset is written, unless the question says Pacific, PT, PST or PDT. (The published `miner.yaml` still says "Pacific when no offset is written".) |

## Answer
`answer`, then the Intent's fields `lmp_usd_per_mwh`, `node_or_zone`, `market`, `interval_start`, `currency`; and `interval_end`, `local_time`, `area`, `hours`, `energy_usd_per_mwh`, `congestion_usd_per_mwh`, `loss_usd_per_mwh`, `ghg_usd_per_mwh`.

## Method
The node is matched by CAISO id, hub name (NP15, SP15, ZP26) or utility area (PG&E, SCE, SDG&E). The time is read as ISO 8601 or in everyday forms; without an offset it is UTC, unless the question says Pacific, PT, PST or PDT, and the answer says so; a date alone gives the simple average of that day's hours (the UTC day, or CAISO's Pacific market day when Pacific is said). A question naming only CAISO or California gets the SP15 hub's figure, named as such, with NP15 and ZP26 beside it. One request to OASIS for that node and time, its zipped CSV unpacked, the LMP row and its energy, congestion, loss and greenhouse-gas rows read. CAISO refuses a second request within five seconds, so one retry waits that long.

## Limits
30 requests a minute. 2 KB a request. No language model. Day-ahead only: no real-time or five-minute prices. CAISO's nodes only: not ERCOT, PJM or Europe. A day's prices appear around 1 pm Pacific the day before; CAISO keeps about three years. A whole day's figure is a simple average, not load-weighted. When many ask at once, CAISO may ask us to wait and the answer is an error to retry.
