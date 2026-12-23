// Downloads the public lists (IPsum, Tor exit list, CISA KEV), builds the indexed forms with the same code the Workers read,
// and writes them to the Workers KV namespaces of osuwon-threat and osuwon-url through the Cloudflare API.
// It also keeps a compact copy of the address ranges AWS and Cloudflare publish for osuwon-footing.
// It runs hourly in GitHub Actions (.github/workflows/refresh-feeds.yml). The Workers only read KV.
//
// Environment (both are GitHub Actions secrets; neither is ever printed):
//   CLOUDFLARE_API_TOKEN    an API token allowed to edit Workers KV Storage on the account
//   CLOUDFLARE_ACCOUNT_ID   the account's id
// Run by hand:  node tools/feeds/refresh.mjs        DRY_RUN=1 downloads and builds but writes nothing.
import { readFileSync } from "node:fs";
import { refreshFeed } from "../../packages/feeds/src/lists.ts";
import { holdBack, nextMeta } from "../../packages/feeds/src/writes.ts";
import { AWS_URL, buildRanges, CLOUDFLARE_URLS, RANGE_KEY } from "../../miners/osuwon-footing/src/ranges.ts";

const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const dry = Boolean(process.env.DRY_RUN);
if (!dry && (!token || !account)) {
  console.error("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID must be set");
  process.exit(2);
}

const namespace = (miner, binding = "LISTS") => {
  const toml = readFileSync(new URL(`../../miners/${miner}/wrangler.toml`, import.meta.url), "utf8");
  const id = new RegExp(`binding = "${binding}"\\s*\\r?\\nid = "([0-9a-f]{32})"`).exec(toml)?.[1];
  if (!id) throw new Error(`no ${binding} namespace id in miners/${miner}/wrangler.toml`);
  return id;
};
const THREAT = namespace("osuwon-threat");
const URL_NS = namespace("osuwon-url");
const FOOTING = namespace("osuwon-footing", "RANGES");
// Which keys each namespace holds: the threat Worker reads all three lists, the url Worker only IPsum. Both read the metadata.
const KEYS_IN = { [THREAT]: ["ipsum:v2", "tor:v2", "kev:v1", "meta:v1"], [URL_NS]: ["ipsum:v2", "meta:v1"] };

const API = process.env.CLOUDFLARE_API_BASE ?? "https://api.cloudflare.com/client/v4";
const valueUrl = (ns, key) => `${API}/accounts/${account}/storage/kv/namespaces/${ns}/values/${encodeURIComponent(key)}`;
const authed = { authorization: `Bearer ${token}` };

async function withRetry(label, work) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      // Messages carry the status and the key, never a header or the token.
      if (attempt === 4) throw new Error(`${label}: ${error.message}`);
      await new Promise((done) => setTimeout(done, attempt * 3000));
    }
  }
}

const readKey = (ns, key) =>
  withRetry(`read ${key}`, async () => {
    const res = await fetch(valueUrl(ns, key), { headers: authed, signal: AbortSignal.timeout(30_000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Cloudflare API answered ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  });

const writeKey = (ns, key, bytes) =>
  withRetry(`write ${key}`, async () => {
    const form = new FormData();
    form.set("value", new Blob([bytes]));
    form.set("metadata", "{}");
    const res = await fetch(valueUrl(ns, key), { method: "PUT", headers: authed, body: form, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`Cloudflare API answered ${res.status}`);
  });

const same = (a, b) => a !== null && a.length === b.length && a.every((v, i) => v === b[i]);
const toBytes = (v) => (typeof v === "string" ? new TextEncoder().encode(v) : new Uint8Array(v));

/** A KV store for refreshFeed: reads come from the threat namespace, a changed list is written to every namespace that holds it, and the metadata is written once at the end, if it is due (packages/feeds/src/writes.ts). */
const writes = { written: 0, unchanged: 0, held: 0, keys: 0 };
let pendingMeta = null;
const storedMeta = JSON.parse(new TextDecoder().decode((dry ? null : await readKey(THREAT, "meta:v1")) ?? new TextEncoder().encode("{}")));
const changed = new Set();
const held = new Set();
const FEED_OF = { "ipsum:v2": "ipsum", "tor:v2": "tor", "kev:v1": "kev" };
const kv = {
  async get(key, type) {
    // The metadata of the feeds already refreshed in this run is held back, so the next feed adds to it.
    if (key === "meta:v1" && pendingMeta !== null) return type === "text" ? pendingMeta : toBytes(pendingMeta).buffer;
    const bytes = dry ? null : await readKey(THREAT, key);
    if (bytes === null) return null;
    return type === "text" ? new TextDecoder().decode(bytes) : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  },
  async put(key, value) {
    if (key === "meta:v1") { pendingMeta = value; return; }
    const bytes = toBytes(value);
    if (dry) return;
    const current = await readKey(THREAT, key);
    if (same(current, bytes)) { writes.unchanged++; return; }
    if (current !== null && holdBack(FEED_OF[key], storedMeta)) { held.add(FEED_OF[key]); writes.held++; return; }
    for (const [ns, keys] of Object.entries(KEYS_IN)) if (keys.includes(key)) { await writeKey(ns, key, bytes); writes.keys++; }
    changed.add(FEED_OF[key]);
    writes.written++;
  },
};

let failed = 0;
for (const feed of ["ipsum", "tor", "kev"]) {
  let result;
  for (let attempt = 1; attempt <= 3; attempt++) {
    result = await refreshFeed(kv, feed);
    if (result.ok) break;
    console.log(`${feed}: attempt ${attempt} failed, ${result.error}`);
    await new Promise((done) => setTimeout(done, attempt * 5000));
  }
  console.log(result.ok ? `${feed}: ok, ${result.entries} entries from ${result.bytes} bytes` : `${feed}: FAILED, ${result.error}`);
  if (!result.ok) failed++;
}
if (pendingMeta !== null && !dry) {
  const fetched = JSON.parse(pendingMeta);
  for (const [ns, keys] of Object.entries(KEYS_IN)) {
    const next = nextMeta(storedMeta, fetched, changed, held, keys.map((k) => FEED_OF[k]).filter(Boolean));
    if (!next.write) { writes.unchanged++; continue; }
    await writeKey(ns, "meta:v1", toBytes(JSON.stringify(next.meta)));
    writes.keys++;
  }
}
// The address ranges. Written when a list changes, and once a day for the date.
try {
  const get = (url) =>
    withRetry(new URL(url).host, async () => {
      const res = await fetch(url, { headers: { "user-agent": "osuwon-refresh/1.0" }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`answered ${res.status}`);
      return res.text();
    });
  const aws = JSON.parse(await get(AWS_URL));
  const cloudflare = (await Promise.all(CLOUDFLARE_URLS.map(get))).join("\n");
  if (!(aws.prefixes?.length > 1000 && aws.ipv6_prefixes?.length > 500 && cloudflare.split(/\s+/).filter(Boolean).length > 10)) throw new Error("a list is far shorter than it should be");
  const bytes = buildRanges(aws, cloudflare, new Date().toISOString().slice(0, 10));
  if (!dry) {
    if (same(await readKey(FOOTING, RANGE_KEY), bytes)) writes.unchanged++;
    else {
      await writeKey(FOOTING, RANGE_KEY, bytes);
      writes.written++;
      writes.keys++;
    }
  }
  console.log(`ranges: ok, ${aws.prefixes.length + aws.ipv6_prefixes.length} AWS entries, ${bytes.length} bytes`);
} catch (error) {
  console.log(`ranges: FAILED, ${error.message}`);
  failed++;
}
console.log(`kv writes: ${writes.keys} (lists changed: ${writes.written}, unchanged: ${writes.unchanged}, held for later: ${writes.held})${dry ? " (dry run: nothing written)" : ""}`);
// A failed feed keeps its old copy in KV; the run is marked failed so GitHub Actions says so.
process.exitCode = failed ? 1 : 0;
