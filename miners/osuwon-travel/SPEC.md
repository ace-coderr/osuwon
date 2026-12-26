# osuwon-travel

Intent `TRAVEL_DISRUPTION_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `route_or_flight` | string, required | A US airport code or city, a route such as JFK-LAX, or a flight with an airport. |

## Answer
`answer`, then the Intent's fields `route_or_flight`, `disrupted`, `status`, `delay_minutes`, `reason`; and `flight`, `airports`, `checked_at`, `covers`.

## Method
Airport codes, K-codes, US city and airport names and routes are read from the request. The FAA's feed is read, kept for a minute, and each named airport's entries given: ground stop, ground delay program (average and maximum), arrival and departure delays (shortest and longest), closure. A closure "to" one class of aircraft is shown as a restriction and does not count as disruption. **Countries covered: the United States and its territories**, and a foreign airport only when the FAA lists it in a program. For a flight number, `disrupted` is true if a named airport is disrupted and null otherwise.

## Limits
40 requests a minute. 2 KB a request. No language model. United States only. Airport-level: the FAA publishes nothing about single flights or routes. Current status only: no forecast, no history. No delay listed does not mean every flight is on time. If the FAA's feed does not answer, a copy up to ten minutes old may be given, with its update time.
