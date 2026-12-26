# osuwon-sla

Intent `SLA_COMPLIANCE_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `service` | string, required | A service such as GitHub, Slack, Dropbox, Zoom, Jira, Gmail or BigQuery, or one of its parts. |
| `period` | string, required | e.g. last 30 days, November 2026, Q3 2026. |

## Answer
`answer`, then the Intent's fields `service`, `uptime_pct`, `sla_target_pct`, `compliant`, `period`; and `window_start`, `window_end`, `counted`, `incidents`, `downtime_minutes`, `other_incidents_not_counted`, `record_begins`.

## Method
The provider's list of past incidents is read. The downtime inside the period is added up, overlaps once. On status pages with components (GitHub, Dropbox, Zoom, Jira, Confluence), each component's status is followed through the incident's updates: a major outage counts in full, a partial one at three tenths and degraded performance not at all, as those pages count them; for a whole service any component's outage counts, and a major or critical incident that names no component counts in full. A Zoom product counts an outage in any of its regions. For Google, outages and disruptions in any region count in full; for Slack, incidents and outages. uptime_pct = 100 × (1 − that time ÷ the length of the period). A period may be `last 30 days`, `November`, `Q3 2026`, `last month`, `since 2026-10-01` or `2026-11-01 to 2026-11-30`. Targets: GitHub 99.9 (per quarter in its agreement); Jira and Confluence 99.95 (Enterprise; 99.9 for Premium); Google Workspace and Maps Platform 99.9; Compute Engine 99.99, Cloud Storage 99.95, Cloud SQL 99.99, BigQuery 99.99, Cloud Run 99.95, Kubernetes Engine 99.95. For Slack, Dropbox and Zoom no figure is used and compliance is not judged. Not covered, because their terms forbid it or do not clearly allow it: AWS, OpenAI, Anthropic, Discord, Reddit, Cloudflare, DigitalOcean, Twilio, Netlify, Figma, Vercel. Microsoft publishes no history that can be added up.

## Limits
30 requests a minute. 2 KB a request. No language model. The provider's own record; no one here monitors the service. Google and Slack incidents are counted whole, for the whole service. No provider's agreement measures downtime this way. A period older than the provider's list gets no figure; a status page holds its last 50 incidents, which for Zoom is about two months. Compared only with the figures GitHub draws on its own status page.
