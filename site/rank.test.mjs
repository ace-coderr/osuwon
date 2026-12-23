import assert from "node:assert/strict";
import { test } from "node:test";
import { later, rankFrom } from "./rank.mjs";

const row = (slug, epoch_id, rank, score) => ({ slug, scores: [{ intent_id: "A", epoch_id, rank, score }] });
const list = [row("first", 260, 1, 0.9), row("ours", 260, 2, 0.5), row("old", 250, 1, 1)];

test("a rank comes with its epoch and the best score of that epoch", () => {
  assert.deepEqual(rankFrom(list, "A", "ours", "2026-12-23T20:00:00Z"), { rank: 2, score: 0.5, epoch: 260, leader: 0.9, read_at: "2026-12-23T20:00:00Z" });
});

test("nothing read keeps the last known rank and its date", () => {
  const known = rankFrom(list, "A", "ours", "2026-12-22T00:00:00Z");
  assert.equal(rankFrom(null, "A", "ours", "x"), null);
  assert.equal(rankFrom(list, "B", "ours", "x"), null);
  assert.equal(later(null, known), known);
  assert.equal(later(known, null), known);
});

test("of two readings the later one is kept", () => {
  const a = { read_at: "2026-12-22T00:00:00Z" };
  const b = { read_at: "2026-12-23T00:00:00Z" };
  assert.equal(later(a, b), b);
  assert.equal(later(b, a), b);
});
