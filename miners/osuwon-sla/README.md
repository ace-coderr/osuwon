# Osuwon SLA

Works out a service's uptime over a period from the provider's own status history, and sets it against the provider's published target where one is used.

- **Intent:** `SLA_COMPLIANCE_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-sla.ace-won.workers.dev/sla`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/sla/

## Try it

```bash
curl -s "https://osuwon-sla.ace-won.workers.dev/sla?service=GitHub%20Actions&period=last%2030%20days"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "GitHub Actions had 99.5978% uptime from 2026-11-26 to 2026-12-26, by GitHub's own status record: 2 counted incidents, 174 minutes. That is below the published target of 99.9%.",
  "service": "GitHub Actions",
  "uptime_pct": 99.5978,
  "sla_target_pct": 99.9,
  "compliant": false,
  "period": "2026-11-26 to 2026-12-26",
  "window_start": "2026-11-26T19:19:57Z",
  "window_end": "2026-12-26T19:19:57Z",
  "counted": "a component's major outage in full and its partial outage at three tenths, as its status page counts them",
  "incidents": 2,
  "downtime_minutes": 174,
  "other_incidents_not_counted": 3,
  "record_begins": "2026-10-30"
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-sla.ace-won.workers.dev/sla?service=AWS%20S3&period=last%2030%20days"
```

Answers `HTTP 200` with `uptime_pct: null` and why: a service not covered (and why, for well-known ones), a period not begun, or a period older than the provider's list of incidents.

## What it adds to the Intent

None of the 32 miners the node listed on this Intent on 26 December 2026 says in its description that it compares two sources, and neither does this one: it reads the one public record and says whose it is.

## Sources and licences

- [GitHub Status API](https://www.githubstatus.com/api) and the [GitHub Online Services SLA](https://github.com/customer-terms/github-online-services-sla)
- The status pages of [Dropbox](https://status.dropbox.com/), [Zoom](https://www.zoomstatus.com/), [Jira](https://jira-software.status.atlassian.com/) and [Confluence](https://confluence.status.atlassian.com/), and [Atlassian's SLA](https://www.atlassian.com/legal/sla)
- [Google Cloud Service Health](https://status.cloud.google.com/), the [Google Workspace Status Dashboard](https://www.google.com/appsstatus/dashboard/) and Google Maps Platform status, with their SLA pages
- [Slack Status API](https://docs.slack.dev/reference/slack-status-api/)

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- The provider's own record; no one here monitors the service.
- Google and Slack incidents are counted whole, for the whole service. No provider's agreement measures downtime this way.
- A period older than the provider's list gets no figure; a status page holds its last 50 incidents, which for Zoom is about two months.
- Compared only with the figures GitHub draws on its own status page.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-sla/test/*.test.ts
```

8 of 8 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 20 of 20 and new cases 10 of 10 on GitHub and Google Cloud, with a third set 10 of 10; on the services added later, first run 20 of 20 and new cases 10 of 10. One earlier case expected no figure for Gmail, which is now covered. Results: [evidence/b2](../../evidence/b2/)
- [Cases](../../tools/unseen-e/) and [the scorer](../../tools/unseen-e/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-sla
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file to register with Telegraph
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all miners

All miners: [the repository](../../README.md).
