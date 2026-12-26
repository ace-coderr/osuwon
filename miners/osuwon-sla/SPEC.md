# osuwon-sla

Intent `SLA_COMPLIANCE_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `service` | string, required | GitHub or one of its parts, Slack, or a Google Cloud product such as BigQuery. |
| `period` | string, required | e.g. last 30 days, November 2026, Q3 2026. |

## Answer
`answer`, then the Intent's fields `service`, `uptime_pct`, `sla_target_pct`, `compliant`, `period`; and `window_start`, `window_end`, `counted`, `incidents`, `downtime_minutes`, `other_incidents_not_counted`, `record_begins`.

## Method
The provider's list of past incidents is read. The downtime inside the period is added up, overlaps once. For GitHub, each component's status is followed through the incident's updates: a major outage counts in full, a partial one at three tenths and degraded performance not at all, as GitHub's status page counts them; for GitHub as a whole any component's outage counts, and a major or critical incident that names no component counts in full. For Google, outages and disruptions in any region count in full; for Slack, incidents and outages. uptime_pct = 100 × (1 − that time ÷ the length of the period). A period may be `last 30 days`, `November`, `Q3 2026`, `last month`, `since 2026-10-01` or `2026-11-01 to 2026-11-30`. Targets: GitHub 99.9 (per quarter in its agreement); Compute Engine 99.99, Cloud Storage 99.95, Cloud SQL 99.99, BigQuery 99.99, Cloud Run 99.95, Kubernetes Engine 99.95; Slack states none.

## Limits
30 requests a minute. 2 KB a request. No language model. The provider's own record; no one here monitors the service. Google and Slack incidents are counted whole, for the whole service. No provider's agreement measures downtime this way. A period older than the provider's list gets no figure; GitHub's list holds its last 50 incidents. Compared only with the figures GitHub draws on its own status page.
