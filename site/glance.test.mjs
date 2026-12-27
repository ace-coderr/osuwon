import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MINERS, READS, USED_BY } from "./content.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("every source in the home page strip is in LICENSES.md and belongs to a miner we have", () => {
  const licences = read("../LICENSES.md");
  for (const [name, keys] of READS) {
    // "UK Sanctions List" and the rest are written there as here; EDGAR is written after SEC.
    assert.ok(licences.includes(name), `${name} is not in LICENSES.md`);
    assert.ok(keys.length && keys.every((k) => MINERS.some((m) => m.key === k)), `${name}: unknown miner`);
  }
});

test("every app in the strip has its own part of the record", () => {
  // GitHub's anchor for a heading: lower case, punctuation dropped, spaces to hyphens.
  const anchors = read("../MCP_EVIDENCE.md").replace(/\r/g, "").split("\n").filter((l) => /^##+ /.test(l))
    .map((l) => l.replace(/^##+ /, "").toLowerCase().replace(/[^\p{L}\p{N} -]/gu, "").replace(/ /g, "-"));
  for (const u of USED_BY) assert.ok(anchors.includes(u.record), `${u.name}: no heading ${u.record}`);
  // Cascade has been offline since 27 December: its past use stays in the record and is not claimed on the site.
  assert.ok(!USED_BY.some((u) => /cascade/i.test(u.name)));
});
