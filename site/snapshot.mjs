// Reads the node's public endpoints and keeps a copy in site/data/status.json, which the site shows when the node cannot be reached from the browser.
// Run by the Pages workflow. No key. What cannot be read keeps its older copy with its older time.
import { readFileSync, writeFileSync } from "node:fs";
import { MINERS, NODE, POOL_INTENTS, SUBMITTER } from "./content.mjs";

const file = new URL("data/status.json", import.meta.url);
let old = {};
try { old = JSON.parse(readFileSync(file, "utf8")); } catch {}

async function get(path) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(NODE + path, { signal: AbortSignal.timeout(15_000) });
      if (r.ok) return await r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

const now = new Date().toISOString().slice(0, 19) + "Z";
const registered = MINERS.filter((m) => m.id);
const [miners, pool] = await Promise.all([
  Promise.all(registered.map((m) => get(`/api/miners/${m.id}`))),
  Promise.all(POOL_INTENTS.map((t) => get(`/api/evalpool/submissions/mine?submitter=${SUBMITTER}&intent_id=${t}`))),
]);

const out = { miners: { ...old.miners }, pool: old.pool };
registered.forEach((m, i) => {
  const r = miners[i]?.miner;
  if (!r || r.slug !== `osuwon-${m.key}`) return;
  const v = r.validation?.[0] ?? {};
  out.miners[m.id] = { status: r.activation_status, reason: r.rejection_reason ?? null, yaml_hash: r.yaml_hash, updated_at: r.updated_at, asked: v.asked ?? null, passed: v.passed ?? null, read_at: now };
});
if (pool.every((p) => Array.isArray(p?.rows))) {
  out.pool = { read_at: now, intents: POOL_INTENTS.map((intent, i) => ({ intent, states: Object.entries(Object.groupBy(pool[i].rows, (r) => r.status)).map(([s, rows]) => [s, rows.length]) })) };
}
const missing = registered.filter((m) => !out.miners[m.id]);
if (missing.length || !out.pool) { console.error("no copy at all of", missing.map((m) => m.key), out.pool ? "" : "pool"); process.exit(1); }
writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
console.log(Object.entries(out.miners).map(([id, m]) => `${id} ${m.status} ${m.read_at === now ? "read now" : `kept from ${m.read_at}`}`).join("\n"), "\npool", JSON.stringify(out.pool.intents.map((p) => p.states)), out.pool.read_at);
