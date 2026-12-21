# Registration status, read from the devnode (2026-12-21 08:25 UTC)

Source: `GET https://devnode.telegraphprotocol.com/api/miners/<id>/validation`. The paths `/api/registrations/by-id/<id>` and
`/api/explorer/miners/<id>/validation` named in the task return 404 on the devnode (the explorer host redirects to a web page, the api host answers 502),
so this endpoint, which the earlier checks used, is the one read. It has no `rejection_reason`, `updated_at` or queue-position field; it has `activation_status`,
a per-intent `state`, `reason` and `decided_at`.

| Registration | Miner | activation_status | Intent state | Reason (as returned) | decided_at |
|---|---|---|---|---|---|
| 6665 | osuwon-cve | **rejected** | rejected, routable false, attempts 1 | answered 2 of 2; 1 of 2 graded answers matched the reference within tolerance; needs 2 | 2026-12-21T07:12:19Z |
| 6716 | osuwon-extract | **active (LIVE)** | approved, routable true, attempts 1 | passed 4 of 5 graded questions; needed 3 | 2026-12-21T07:11:26Z |

Raw responses: `evidence/registration-6665.json`, `evidence/registration-6716.json`.
