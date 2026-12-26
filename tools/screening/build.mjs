// Downloads the OFAC SDN and Consolidated lists and the UK Sanctions List, indexes their names with the same code the Worker reads,
// and writes the shards to the Workers KV namespace of osuwon-screening. It writes only when a list has changed.
// Only names, aliases, the entry reference, the type, the programme and the date designated are kept.
//   node tools/screening/build.mjs                  write through the Cloudflare API (CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID)
//   node tools/screening/build.mjs --out file.json  write a file for `wrangler kv bulk put` instead
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { canon, core, shardOf, SHARDS, words } from "../../miners/osuwon-screening/src/names.ts";

const AGENT = "osuwon-screening/1.0 github.com/ace-coderr/osuwon";
const OFAC = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/";
const UK = "https://sanctionslist.fcdo.gov.uk/docs/UK-Sanctions-List.csv";

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(180_000) });
      if (!res.ok) throw new Error(`answered ${res.status}`);
      return { text: await res.text(), modified: res.headers.get("last-modified") };
    } catch (error) {
      if (attempt === 6) throw new Error(`${url}: ${error.cause?.code ?? error.message}`);
      await new Promise((done) => setTimeout(done, attempt * 4000));
    }
  }
}

export function* csv(text) {
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field.replace(/\r$/, "")); yield row; row = []; field = ""; }
    else field += c;
  }
  if (field || row.length) { row.push(field); yield row; }
}

const none = (v) => (v === undefined || v.trim() === "-0-" ? "" : v.trim());
const tidy = (v) => v.replace(/[\t\n\r ]+/g, " ").trim();
const day = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");

/** Names of one OFAC pair of files: the listed name, its aliases, and the weak aliases quoted in the remarks. */
export function ofac(primary, alternates, list) {
  const entries = new Map(), out = [];
  const add = (entry, name, kind) => { const e = entries.get(entry); if (e && name) out.push({ ...e, name, kind, entry, list }); };
  for (const r of csv(primary)) {
    if (!/^\d+$/.test(r[0]?.trim())) continue;
    const type = none(r[2]) === "individual" ? "i" : none(r[2]) === "vessel" ? "v" : none(r[2]) === "aircraft" ? "a" : "e";
    entries.set(r[0].trim(), { type, programme: tidy(none(r[3]).replace(/\] \[/g, ", ")), designated: "" });
    add(r[0].trim(), none(r[1]), "p");
    for (const weak of none(r[11]).matchAll(/a\.k\.a\. '([^']+)'/g)) add(r[0].trim(), weak[1], "w");
  }
  for (const r of csv(alternates)) add(r[0]?.trim(), none(r[3]), "a");
  return out;
}

export function uk(text) {
  const rows = csv(text);
  const stamp = rows.next().value[0];
  const header = rows.next().value;
  const at = (name) => { const i = header.indexOf(name); if (i < 0) throw new Error(`the UK list has no column "${name}"`); return i; };
  const id = at("Unique ID"), parts = [1, 2, 3, 4, 5, 6].map((n) => at(`Name ${n}`)), kind = at("Name type"), strength = at("Alias strength"), regime = at("Regime Name"), type = at("Designation Type"), date = at("Date Designated");
  const seen = new Set(), out = [];
  for (const r of rows) {
    if (!r[id]) continue;
    const name = tidy(parts.map((i) => r[i] ?? "").join(" "));
    const [d, m, y] = (r[date] ?? "").split("/");
    const line = {
      name, list: "U", entry: r[id].trim(), kind: /weak|low/i.test(r[strength]) ? "w" : /^primary name/i.test(r[kind]) ? "p" : "a",
      type: /individual/i.test(r[type]) ? "i" : /ship/i.test(r[type]) ? "v" : "e",
      programme: tidy(r[regime].replace(/^The /, "").replace(/ \(Sanctions\).*$/, "")), designated: y ? `${y}-${m}-${d}` : "",
    };
    const key = `${line.entry}|${name.toLowerCase()}`;
    if (name && !seen.has(key)) { seen.add(key); out.push(line); }
  }
  return { entries: out, date: day(/Report Date:\s*(.+)$/.exec(stamp)?.[1] + " UTC") };
}

export function index(lines) {
  const shards = Array.from({ length: SHARDS }, () => []);
  for (const l of lines) {
    const all = words(l.name);
    if (!all.length) continue;
    // The words first, each with a space either side, for the Worker's search.
    const row = [` ${all.join(" ")} `, tidy(l.name), l.kind, l.list, l.entry, l.type, l.programme, l.designated].join("\t");
    for (const n of new Set(core(all).map((w) => shardOf(canon(w))))) shards[n].push(row);
  }
  return shards.map((s) => s.sort().join("\n"));
}

const digest = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);

/** The shards that differ from what the last record says is stored, as `kv bulk` pairs. With no such record, all of them. */
export const changed = (shards, stored) => shards.flatMap((value, n) => (stored?.[n] === digest(value) ? [] : [{ key: `s:${n}`, value }]));

async function main() {
  const files = {};
  for (const f of ["SDN.CSV", "ALT.CSV", "CONS_PRIM.CSV", "CONS_ALT.CSV"]) files[f] = await download(OFAC + f);
  files.UK = await download(UK);
  const sdn = ofac(files["SDN.CSV"].text, files["ALT.CSV"].text, "O");
  const cons = ofac(files["CONS_PRIM.CSV"].text, files["CONS_ALT.CSV"].text, "C");
  const british = uk(files.UK.text);
  // A short or broken download must not replace a good list.
  for (const [label, got, least] of [["SDN", sdn.length, 20_000], ["Consolidated", cons.length, 500], ["UK", british.entries.length, 8_000]]) {
    if (got < least) throw new Error(`${label}: only ${got} names; the old lists are kept`);
  }
  const shards = index([...sdn, ...cons, ...british.entries]);
  const meta = {
    version: digest(shards.join("\f")),
    parts: shards.map(digest),
    built_at: new Date().toISOString(),
    lists: [
      { code: "O", date: day(files["SDN.CSV"].modified), names: sdn.length },
      { code: "C", date: day(files["CONS_PRIM.CSV"].modified), names: cons.length },
      { code: "U", date: british.date, names: british.entries.length },
    ],
  };
  const sizes = shards.map((s) => Buffer.byteLength(s));
  console.log(`names: SDN ${sdn.length}, Consolidated ${cons.length}, UK ${british.entries.length}; ${SHARDS} shards, largest ${Math.max(...sizes)} bytes, total ${sizes.reduce((a, b) => a + b, 0)}; version ${meta.version}`);
  console.log(`list dates: ${meta.lists.map((l) => `${l.code} ${l.date}`).join(", ")}`);
  const record = { key: "meta", value: JSON.stringify(meta) };

  const out = process.argv.indexOf("--out");
  if (out >= 0) return void writeFileSync(process.argv[out + 1], JSON.stringify([...changed(shards), record]));

  const token = process.env.CLOUDFLARE_API_TOKEN, account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !account) throw new Error("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID must be set");
  const toml = readFileSync(new URL("../../miners/osuwon-screening/wrangler.toml", import.meta.url), "utf8");
  const namespace = /binding = "LISTS"\s*\r?\nid = "([0-9a-f]{32})"/.exec(toml)?.[1];
  if (!namespace) throw new Error("no LISTS namespace id in miners/osuwon-screening/wrangler.toml");
  const api = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}`;
  const headers = { authorization: `Bearer ${token}` };
  const old = await fetch(`${api}/values/meta`, { headers });
  const stored = old.ok ? await old.json() : null;
  if (stored?.version === meta.version) return void console.log("unchanged: nothing written");
  const fresh = changed(shards, stored?.parts);
  // The shards first and the record of them last.
  for (const batch of [fresh, [record]]) {
    const res = await fetch(`${api}/bulk`, { method: "PUT", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(batch) });
    if (!res.ok) throw new Error(`Cloudflare API answered ${res.status} to the write`);
  }
  console.log(`${fresh.length + 1} keys written`);
}

if (process.argv[1]?.endsWith("build.mjs")) await main();
