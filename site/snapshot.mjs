// Reads the node's public endpoints and keeps a copy in site/data/status.json, which the site shows when the node cannot be reached from the browser.
// Run by the Pages workflow. No key. What cannot be read keeps its older copy with its older time.
import { readFileSync, writeFileSync } from "node:fs";
import { MINERS, NODE, POOL_INTENTS, SUBMITTER, UPTIME } from "./content.mjs";
import { later, rankFrom } from "./rank.mjs";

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

/**
 * A submitted miner has no number written anywhere here. It is found on the node as the registration that names our own file
 * and belongs to the same address as our first one: in the node's list once it is live, or else by asking for the numbers after ours.
 */
async function discover(wanted, known) {
  const found = new Map();
  if (!wanted.length || !known.length) return found;
  const file = (m) => `https://raw.githubusercontent.com/ace-coderr/osuwon/main/miners/osuwon-${m.key}/miner.yaml`;
  const owner = (await get(`/api/miners/${known[0]}`))?.miner?.miner_address;
  const list = await get("/api/miners");
  for (const m of wanted) {
    const rows = (Array.isArray(list) ? list : []).filter((r) => r.yaml_url === file(m));
    if (rows.length) found.set(m.key, Math.max(...rows.map((r) => Number(r.id))));
  }
  if (!owner) return found;
  const ask = async (id) => {
    try {
      const r = await fetch(`${NODE}/api/miners/${id}`, { signal: AbortSignal.timeout(15_000) });
      return r.ok ? (await r.json()).miner : r.status === 404 ? null : undefined;
    } catch { return undefined; }
  };
  // Stops at the end of the numbers (40 in a row that do not exist), when the node keeps failing, or after 2000.
  for (let start = Math.max(...known) + 1, gone = 0, failed = 0, end = start + 2000; start < end && gone < 40 && failed < 30 && found.size < wanted.length; start += 8) {
    const rows = await Promise.all(Array.from({ length: 8 }, (_, i) => ask(start + i)));
    rows.forEach((r, i) => {
      if (r === undefined) return void failed++;
      if (r === null) return void gone++;
      gone = 0;
      const m = wanted.find((w) => r.yaml_url === file(w) && r.miner_address === owner);
      if (m) found.set(m.key, start + i);
    });
  }
  return found;
}

const numberOf = (key) => Number(Object.keys(old.miners ?? {}).find((id) => old.miners[id].slug === `osuwon-${key}`)) || undefined;
const fixed = MINERS.map((m) => m.id ?? numberOf(m.key)).filter(Boolean);
// Every miner without a number is looked for, so one registered in the browser appears by itself.
const found = await discover(MINERS.filter((m) => !m.id && !numberOf(m.key)), fixed);
const registered = MINERS.map((m) => ({ ...m, id: m.id ?? numberOf(m.key) ?? found.get(m.key) })).filter((m) => m.id);
const [miners, pool] = await Promise.all([
  Promise.all(registered.map((m) => get(`/api/miners/${m.id}`))),
  Promise.all(POOL_INTENTS.map((t) => get(`/api/evalpool/submissions/mine?submitter=${SUBMITTER}&intent_id=${t}`))),
]);

// The ranking is only in the node's list of all miners. It is kept with the time it was read, since it changes every epoch.
// What the site last published can be newer than the committed copy, so a rank the node does not give now is kept from the later of the two.
const list = await get("/api/miners");
const published = await fetch("https://ace-coderr.github.io/osuwon/data/status.json", { signal: AbortSignal.timeout(15_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const rankOf = (m) => rankFrom(list, m.intent, `osuwon-${m.key}`, now) ?? later(old.miners?.[m.id]?.ranking, published?.miners?.[m.id]?.ranking);

const uptime = await fetch(UPTIME, { signal: AbortSignal.timeout(15_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

// The readings taken from outside Cloudflare, kept by .github/workflows/uptime.yml.
const outside = await fetch("https://raw.githubusercontent.com/ace-coderr/osuwon/uptime-log/summary.json", { signal: AbortSignal.timeout(15_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const out = { miners: { ...old.miners }, pool: old.pool, uptime: uptime?.since ? uptime : (old.uptime ?? null), outside: outside?.since ? outside : (old.outside ?? null) };
registered.forEach((m, i) => {
  const r = miners[i]?.miner;
  if (!r || r.slug !== `osuwon-${m.key}`) return;
  const v = r.validation?.[0] ?? {};
  out.miners[m.id] = { slug: r.slug, status: r.activation_status, reason: r.rejection_reason ?? null, yaml_hash: r.yaml_hash, updated_at: r.updated_at, state: v.state ?? null, asked: v.asked ?? null, passed: v.passed ?? null, read_at: now, ranking: rankOf(m) };
});
if (pool.every((p) => Array.isArray(p?.rows))) {
  out.pool = { read_at: now, intents: POOL_INTENTS.map((intent, i) => ({ intent, states: Object.entries(Object.groupBy(pool[i].rows, (r) => r.status)).map(([s, rows]) => [s, rows.length]) })) };
}
// A newly found number may not be readable yet; only the miners whose numbers were already known must have a copy.
const missing = registered.filter((m) => !out.miners[m.id] && !found.has(m.key));
if (missing.length || !out.pool) { console.error("no copy at all of", missing.map((m) => m.key), out.pool ? "" : "pool"); process.exit(1); }
writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
console.log(Object.entries(out.miners).map(([id, m]) => `${id} ${m.status} ${m.read_at === now ? "read now" : `kept from ${m.read_at}`}`).join("\n"), "\npool", JSON.stringify(out.pool.intents.map((p) => p.states)), out.pool.read_at);
