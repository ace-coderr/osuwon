import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";

// The local Workers runtime refuses to start an entry file that exports anything but handlers, so `wrangler dev` would fail.
test("every miner's entry file exports only handlers", async () => {
  for (const name of readdirSync(new URL("../../../miners/", import.meta.url))) {
    const entry: Record<string, unknown> = await import(`../../../miners/${name}/src/index.ts`);
    for (const [key, value] of Object.entries(entry)) assert.ok(typeof value === "function" || (typeof value === "object" && value !== null && "fetch" in value), `${name} exports ${key}`);
  }
});
