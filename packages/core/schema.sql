-- The D1 database "osuwon-budget", shared by the three model miners.
-- Apply: wrangler d1 execute osuwon-budget --remote --file packages/core/schema.sql
CREATE TABLE IF NOT EXISTS neurons (day TEXT PRIMARY KEY, used REAL NOT NULL);
CREATE TABLE IF NOT EXISTS calls (at TEXT NOT NULL, miner TEXT NOT NULL, ip TEXT NOT NULL, method TEXT NOT NULL, path TEXT NOT NULL, status INTEGER NOT NULL, agent TEXT NOT NULL, code TEXT, reason TEXT);
-- Citation: when arXiv was last asked, so all instances together keep its one request every three seconds.
CREATE TABLE IF NOT EXISTS lease (name TEXT PRIMARY KEY, at INTEGER NOT NULL);
-- On a database made before 2026-12-22: ALTER TABLE calls ADD COLUMN code TEXT; ALTER TABLE calls ADD COLUMN reason TEXT;
CREATE INDEX IF NOT EXISTS calls_at ON calls (at);
