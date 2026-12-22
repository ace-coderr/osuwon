# Uptime and latency of our live miners

1 readings from 2026-12-22T13:16:53.461Z to 2026-12-22T13:16:53.461Z. Each is one `GET /health` per miner from a GitHub-hosted runner.
It shows that the Worker is reachable and how long that takes from there. It does not call a model or an upstream source, so it says
nothing about whether answers are right. GitHub runs scheduled jobs late or skips them, so the gaps between readings are uneven.

| Miner | Checks | Failed | Up | Median ms | p95 ms |
|---|---|---|---|---|---|
| osuwon-classify | 1 | 0 | 100.00% | 428 | 428 |
| osuwon-extract | 1 | 0 | 100.00% | 361 | 361 |
| osuwon-threat | 1 | 0 | 100.00% | 560 | 560 |
| osuwon-url | 1 | 0 | 100.00% | 467 | 467 |
