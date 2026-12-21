-- The CVE miner's call log. One row per request, and nothing else: time, the caller's address, the path,
-- the CVE identifier asked for, the CVSS score we answered with, and the HTTP status. No header, body or query is kept.
-- Rows older than 30 days are deleted. No route serves this table; it is read with `wrangler d1 execute`.
CREATE TABLE IF NOT EXISTS cve_calls (
  at TEXT NOT NULL,
  ip TEXT NOT NULL,
  path TEXT NOT NULL,
  cve_id TEXT,
  score REAL,
  status INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cve_calls_at ON cve_calls (at);
