// One uptime and latency reading of every live miner: GET /health and nothing else, so no model is called and no money is spent.
//   node tools/uptime/check.mjs <folder>     appends to <folder>/uptime.jsonl and rewrites <folder>/UPTIME.md
// "Live" is what the node lists as active. When the node cannot be read, the miners of the last reading are checked again, so an
// outage on the node's side never leaves a gap in our own log.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const NODE = "https://devnode.telegraphprotocol.com";
const dir = process.argv[2] ?? ".";
const log = join(dir, "uptime.jsonl");
const read = () => (existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

async function liveFromNode() {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${NODE}/api/miners`, { signal: AbortSignal.timeout(60_000) });
      if (res.ok) {
        const ours = (await res.json()).filter((m) => m.yaml_url?.includes("/ace-coderr/osuwon/")).map((m) => m.slug);
        if (ours.length) return ours;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 5000));
  }
  return null;
}

function lastKnown() {
  const last = read().at(-1);
  if (last) return last.checks.map((c) => c.miner);
  const status = JSON.parse(readFileSync(new URL("../../site/data/status.json", import.meta.url), "utf8"));
  return Object.values(status.miners).filter((m) => m.status === "active").map((m) => m.slug);
}

async function check(miner) {
  const started = performance.now();
  try {
    const res = await fetch(`https://${miner}.ace-won.workers.dev/health`, { headers: { "user-agent": "osuwon-uptime/1.0" }, signal: AbortSignal.timeout(15_000) });
    const body = await res.json().catch(() => null);
    return { miner, http: res.status, ms: Math.round(performance.now() - started), ok: res.status === 200 && body?.ok === true };
  } catch (error) {
    return { miner, http: 0, ms: Math.round(performance.now() - started), ok: false, error: error.name };
  }
}

const fromNode = await liveFromNode();
const miners = (fromNode ?? lastKnown()).filter((m) => /^osuwon-[a-z]+$/.test(m)).sort();
const checks = [];
for (const miner of miners) checks.push(await check(miner));
appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), list: fromNode ? "node" : "last known", checks }) + "\n");

const readings = read();
const at = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
const rows = [...new Set(readings.flatMap((r) => r.checks.map((c) => c.miner)))].sort().map((miner) => {
  const all = readings.flatMap((r) => r.checks.filter((c) => c.miner === miner));
  const ms = all.filter((c) => c.ok).map((c) => c.ms).sort((a, b) => a - b);
  return `| ${miner} | ${all.length} | ${all.length - ms.length} | ${((100 * ms.length) / all.length).toFixed(2)}% | ${ms.length ? at(ms, 0.5) : "-"} | ${ms.length ? at(ms, 0.95) : "-"} |`;
});
writeFileSync(join(dir, "UPTIME.md"), [
  "# Uptime and latency of our live miners",
  "",
  `${readings.length} readings from ${readings[0].at} to ${readings.at(-1).at}. Each is one \`GET /health\` per miner from a GitHub-hosted runner.`,
  "It shows that the Worker is reachable and how long that takes from there. It does not call a model or an upstream source, so it says",
  "nothing about whether answers are right. GitHub runs scheduled jobs late or skips them, so the gaps between readings are uneven.",
  "",
  "| Miner | Checks | Failed | Up | Median ms | p95 ms |",
  "|---|---|---|---|---|---|",
  ...rows,
  "",
].join("\n"));
console.log(fromNode ? "live list from the node" : "node unreadable: last known list", "\n" + checks.map((c) => `${c.miner} ${c.http} ${c.ms} ms ${c.ok ? "ok" : "FAILED"}`).join("\n"));
