import { test } from "node:test";
import assert from "node:assert/strict";
import { holdBack, nextMeta } from "../src/writes.ts";
import { loadKev } from "../src/lists.ts";
import type { Meta } from "../src/lists.ts";

const now = Date.parse("2026-12-23T12:00:00Z");
const at = (hours: number) => ({ fetched_at: new Date(now - hours * 3_600_000).toISOString(), entries: 1, bytes: 1, sha256: "x" });

test("the Tor list is replaced at most every three hours; the others whenever they change", () => {
  assert.equal(holdBack("tor", { tor: at(1) }, now), true);
  assert.equal(holdBack("tor", { tor: at(4) }, now), false);
  assert.equal(holdBack("tor", {}, now), false);
  assert.equal(holdBack("ipsum", { ipsum: at(1) }, now), false);
});

test("the record is written when a list was, or after six hours, and otherwise left alone", () => {
  const stored: Meta = { ipsum: at(2), tor: at(2), kev: at(2) };
  const fetched: Meta = { ipsum: at(0), tor: at(0), kev: at(0) };
  const all = ["ipsum", "tor", "kev"] as const;
  assert.equal(nextMeta(stored, fetched, new Set(), new Set(), [...all], now).write, false);
  assert.equal(nextMeta(stored, fetched, new Set(["ipsum"]), new Set(), [...all], now).write, true);
  // A namespace that does not hold the changed list is not written for it.
  assert.equal(nextMeta(stored, fetched, new Set(["kev"]), new Set(), ["ipsum"], now).write, false);
  const old: Meta = { ipsum: at(7), tor: at(7), kev: at(7) };
  assert.equal(nextMeta(old, fetched, new Set(), new Set(), ["ipsum"], now).write, true);
});

test("a held-back or failed feed keeps its stored entry", () => {
  const stored: Meta = { ipsum: at(8), tor: at(1) };
  const next = nextMeta(stored, { tor: at(0) }, new Set(), new Set(["tor"]), ["ipsum", "tor"], now);
  assert.equal(next.meta.tor, stored.tor);
  assert.equal(next.meta.ipsum, stored.ipsum);
  assert.equal(next.write, false);
});

test("when KV stops answering, the list already held goes on being used", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now });
  let up = true;
  const kv = { get: async () => { if (!up) throw new Error("429"); return "CVE-2021-44228\t2021-12-10\tApache\tLog4j2"; }, put: async () => {} };
  assert.equal((await loadKev(kv as any))!.size, 1);
  up = false;
  t.mock.timers.tick(11 * 60_000);
  assert.equal((await loadKev(kv as any))!.size, 1);
});
