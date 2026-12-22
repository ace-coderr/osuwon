-- Apply: wrangler d1 execute osuwon-budget --remote --file tools/uptime/schema.sql
CREATE TABLE IF NOT EXISTS uptime (at TEXT NOT NULL, miner TEXT NOT NULL, http INTEGER NOT NULL, ms INTEGER NOT NULL, ok INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS uptime_miner ON uptime (miner, ms);
