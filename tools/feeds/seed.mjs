// Loads a Worker's lists into its KV namespace by hand, from the live sources, with the same code the hourly GitHub Actions job runs
// (tools/feeds/refresh.mjs). The job keeps them current; this is for the first fill, a recreated namespace, or when the job cannot run.
//   node tools/feeds/seed.mjs threat|url            (needs a wrangler login)
//   node tools/feeds/seed.mjs threat|url --local    fills the local copy that `wrangler dev` reads; no account needed
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { refreshFeed } from "../../packages/feeds/src/lists.ts";

const which = process.argv[2];
const feeds = { threat: ["ipsum", "tor", "kev"], url: ["ipsum"] }[which];
if (!feeds) throw new Error("usage: node tools/feeds/seed.mjs threat|url [--local]");
const local = process.argv.includes("--local");
const toml = readFileSync(new URL(`../../miners/osuwon-${which}/wrangler.toml`, import.meta.url), "utf8");
const id = /binding = "LISTS"\s*\nid = "([0-9a-f]{32})"/.exec(toml)?.[1];
if (!id) throw new Error("no LISTS namespace id in wrangler.toml");

const data = new Map();
const kv = { async get(k) { return data.get(k) ?? null; }, async put(k, v) { data.set(k, v); } };
for (const feed of feeds) {
  const r = await refreshFeed(kv, feed);
  console.log(feed, r.ok ? `ok: ${r.entries} entries from ${r.bytes} bytes` : `FAILED: ${r.error}`);
  if (!r.ok) process.exit(1);
}
const dir = join(tmpdir(), `osuwon-seed-${which}`);
mkdirSync(dir, { recursive: true });
const wrangler = new URL("../../node_modules/wrangler/bin/wrangler.js", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
for (const [key, value] of data) {
  const file = join(dir, key.replace(/[^a-z0-9]/gi, "_"));
  writeFileSync(file, typeof value === "string" ? value : Buffer.from(value));
  execFileSync("node", [decodeURIComponent(wrangler), "kv", "key", "put", key, "--path", file, "--namespace-id", id, local ? "--local" : "--remote"], { cwd: new URL(`../../miners/osuwon-${which}/`, import.meta.url), stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, CI: "1", WRANGLER_HIDE_BANNER: "true" } });
  console.log("stored", key, typeof value === "string" ? value.length : value.byteLength, "bytes");
}
