import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, existsSync } from "node:fs";
// @ts-ignore a plain script without types
import { check, CHECKS, summarise } from "./outside.mjs";

test("every miner in the repository is checked", () => {
  const miners = readdirSync(new URL("../../miners/", import.meta.url)).filter((n) => existsSync(new URL(`../../miners/${n}/src`, import.meta.url)));
  assert.deepEqual(miners.map((n) => n.replace("osuwon-", "")).sort(), Object.keys(CHECKS).sort());
});

test("an error answer is a failed check, and the totals count it", async () => {
  const down = await check("storm", CHECKS.storm, async () => new Response('{"error":{"code":"unavailable"}}', { status: 503 }));
  const up = await check("storm", CHECKS.storm, async () => new Response('{"answer":"calm"}'));
  assert.deepEqual([down.ok, down.code, up.ok], [false, "unavailable", true]);
  const out = summarise([{ at: "a", ...down }, { at: "b", ...up, ms: 40 }]);
  assert.deepEqual([out.readings, out.miners[0].checks, out.miners[0].failed, out.miners[0].median_ms], [2, 2, 1, 40]);
});
