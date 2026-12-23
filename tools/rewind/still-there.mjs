// "Still there now": asks MrNetwork's Truvian lookup about each CONFIRMED shop of the scored Rewind cases, once, and keeps
// a dated copy so that our page does not depend on that server. It reads a shop's home page and public DNS when asked.
// A supplier it does not list is unknown, never "removed": a review widget often loads only on product pages.
// This is apart from the blind score. Usage: node tools/rewind/still-there.mjs [private folder for the full replies]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SOURCE = "https://truth.truvian.xyz/intel/deps/lookup?domain=";
const out = new URL("../../site/data/still-there.json", import.meta.url);
const keep = process.argv[2];
if (keep) mkdirSync(keep, { recursive: true });

/** The facts kept for one shop: what was seen of the supplier, or why nothing could be. */
export function reading(body, supplier) {
  const named = (body.dependencies ?? []).filter((d) => `${d.provider} ${d.evidence}`.toLowerCase().includes(supplier.toLowerCase()));
  const best = named.find((d) => d.tier === "strong") ?? named[0] ?? null;
  const blocked = Boolean(body.homepage?.blocked || body.not_observable || !body.homepage || body.homepage.http_status !== 200);
  return {
    observed_at: body.observed_at ?? null,
    state: best ? "seen" : blocked ? "not observable" : "not seen on the home page",
    strength: best?.tier ?? null,
    signal: best?.signal ?? null,
  };
}

async function main() {
  const { incidents } = JSON.parse(readFileSync(new URL("../../miners/osuwon-footing/src/rewind.json", import.meta.url), "utf8"));
  const shops = {};
  for (const [id, incident] of Object.entries(incidents)) {
    shops[id] = {};
    for (const { shop } of incident.confirmed_shops) {
      try {
        const res = await fetch(SOURCE + encodeURIComponent(shop), { headers: { "user-agent": "research-client/1.0" }, signal: AbortSignal.timeout(60_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        if (body.domain !== shop) throw new Error("answered for another name");
        if (keep) writeFileSync(join(keep, `${shop}.json`), JSON.stringify(body, null, 1));
        shops[id][shop] = reading(body, incident.supplier);
      } catch (error) {
        shops[id][shop] = { observed_at: new Date().toISOString(), state: "lookup failed", strength: null, signal: null };
        console.log(shop, "failed:", error.message);
      }
      console.log(id, shop, shops[id][shop].state, shops[id][shop].strength ?? "");
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  writeFileSync(out, `${JSON.stringify({ source: "MrNetwork (Truvian)", url: SOURCE, read: new Date().toISOString().slice(0, 10), shops }, null, 1)}\n`);
}

if (process.argv[1]?.endsWith("still-there.mjs")) await main();
