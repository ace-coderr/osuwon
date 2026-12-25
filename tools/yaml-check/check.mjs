// Checks each miner.yaml against the documented closed field sets, against the intent's request and response
// fields, and against a live answer. Usage: node tools/yaml-check/check.mjs   (prints the sha256 to register)
// OFFLINE=1 leaves out the live answer, so no request reaches a miner.
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as yaml from "js-yaml";

const root = new URL("../../", import.meta.url);
const NODE = "https://devnode.telegraphprotocol.com";
const only = (where, obj, keys, problems) => {
  for (const k of Object.keys(obj ?? {})) if (!keys.includes(k)) problems.push(`${where}: field ${k} is not allowed`);
};
const at = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);
const get = async (url, init) => {
  for (let i = 0; ; i++) {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
    } catch (error) {
      if (i === 5) throw error;
      await new Promise((done) => setTimeout(done, 3000));
    }
  }
};

let bad = 0;
for (const name of process.argv.slice(2).length ? process.argv.slice(2) : ["osuwon-covenant", "osuwon-extract", "osuwon-classify", "osuwon-cve", "osuwon-threat", "osuwon-url"]) {
  // "osuwon-extract:v2" checks that miner's miner.v2.yaml, the file held back for its next updateMiner.
  const [dir, v2] = name.split(":");
  const bytes = readFileSync(new URL(`miners/${dir}/miner${v2 ? ".v2" : ""}.yaml`, root));
  const y = yaml.load(bytes.toString("utf8"));
  const problems = [];
  if (bytes.includes(13)) problems.push("file has CR line endings");
  only("root", y, ["version", "kind", "id", "slug", "protocol", "name", "description", "base_url", "docs", "auth", "endpoints", "semantics", "intent_mapping", "errors", "limitations", "input_schema", "output_schema", "polling", "cache_ttl_sec", "rate_limit_per_sec", "circuit_threshold", "circuit_cooldown_seconds", "on_chain"], problems);
  for (const k of ["version", "kind", "slug", "name", "base_url"]) if (!y[k]) problems.push(`missing ${k}`);
  if (y.version !== "1") problems.push("version must be the string 1");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(y.slug) || y.slug !== dir) problems.push("slug");
  only("semantics", y.semantics, ["signal_mapping", "supported_intents"], problems);
  only("signal_mapping", y.semantics.signal_mapping, ["confidence_field", "label_field", "reason_field"], problems);
  for (const [i, l] of y.limitations.entries()) only(`limitations.${i}`, l, ["code", "message", "param", "property", "value_bytes", "value_num", "operator", "window_seconds"], problems);
  const params = {};
  for (const [i, e] of y.endpoints.entries()) {
    only(`endpoints.${i}`, e, ["path", "external_path", "method", "description", "intents", "params", "endpoint_base_url", "content_type", "multipart_fields", "param_map"], problems);
    for (const k of ["path", "external_path", "method", "description", "intents"]) if (!e[k]) problems.push(`endpoint missing ${k}`);
    for (const group of Object.values(e.params ?? {}))
      for (const p of [...(group.required ?? []), ...(group.optional ?? [])]) {
        only(`param ${p.name}`, p, ["name", "type", "intents", "description", "accepted_fields"], problems);
        params[p.name] = p;
      }
  }
  // Since 2026-12-22 (between 04:24 and 05:21 UTC) the node refuses a YAML without both schemas: (root): Must validate "then" as "if" was valid,
  // input_schema is required, output_schema is required. The "if" is not published. It hit a POST miner (covenant) and a GET miner (cve) alike, so it is
  // read here as kind: miner, i.e. every miner. YAMLs accepted earlier stay active until their next updateMiner. See evidence/yaml-schema-rule.md.
  if (y.kind === "miner" && !(y.input_schema && y.output_schema)) problems.push("input_schema and output_schema are required on the next registerMiner or updateMiner");
  if (y.input_schema) {
    const groups = y.endpoints.flatMap((e) => Object.values(e.params ?? {}));
    const declared = groups.flatMap((g) => [...(g.required ?? []), ...(g.optional ?? [])]);
    const needed = groups.flatMap((g) => g.required ?? []).map((q) => q.name);
    const props = y.input_schema.properties ?? {};
    if (y.input_schema.type !== "object") problems.push("input_schema.type must be object");
    for (const q of declared) if (!props[q.name]) problems.push(`input_schema has no property for the param ${q.name}`);
    for (const r of y.input_schema.required ?? []) if (!needed.includes(r)) problems.push(`input_schema requires ${r}, which is not a required param`);
    // A file that answers several kinds of question states each kind's needs under anyOf.
    const stated = [...(y.input_schema.required ?? []), ...(y.input_schema.anyOf ?? []).flatMap((o) => o.required ?? [])];
    for (const r of needed) if (!stated.includes(r)) problems.push(`input_schema does not require the required param ${r}`);
  }
  if (y.output_schema) {
    if (y.output_schema.type !== "object") problems.push("output_schema.type must be object");
    for (const [intent, map] of Object.entries(y.intent_mapping ?? {}))
      for (const [field, spec] of Object.entries(map.output ?? {})) {
        let node = y.output_schema;
        for (const part of String(spec.path).split(".")) {
          node = node?.properties?.[part];
        }
        if (!node) problems.push(`${intent}: mapped path ${spec.path} (${field}) is not described by output_schema`);
      }
  }
  for (const intent of y.semantics.supported_intents) {
    const schema = await (await get(`${NODE}/engine/v1/intents/${intent}`)).json();
    const map = y.intent_mapping[intent];
    const endpoint = y.endpoints.find((e) => e.path === map?.endpoint);
    if (!endpoint?.intents.includes(intent)) problems.push(`${intent}: mapping has no endpoint serving it`);
    const inputs = schema.request.params.map((p) => p.name);
    for (const [param, spec] of Object.entries(map.input)) {
      if (!params[param]) problems.push(`${intent}: input ${param} is not a declared param`);
      // Some Intents now declare no inputs at all (CVE_LOOKUP_CVSS, read 2026-12-25); there is then nothing to check the name against.
      if (inputs.length && !inputs.includes(spec.from)) problems.push(`${intent}: ${spec.from} is not an intent input`);
    }
    const fields = schema.response.fields.map((f) => f.name);
    for (const f of fields) if (!map.output[f]) problems.push(`${intent}: response field ${f} is not mapped`);
    for (const f of Object.keys(map.output)) if (!fields.includes(f)) problems.push(`${intent}: ${f} is not a response field`);

    // Every mapped path must exist in what the live miner answers.
    if (process.env.OFFLINE) continue;
    const sampleFile = ["cases", "dec21c-fixed", "dec22-fixed"].map((d) => new URL(`tools/node-check/${d}/${dir}.json`, root)).find((f) => existsSync(f));
    const sample = JSON.parse(readFileSync(sampleFile, "utf8")).cases[0].params;
    const url = new URL(y.base_url + endpoint.external_path);
    if (endpoint.method === "GET") url.search = new URLSearchParams(sample);
    const res = await get(url, endpoint.method === "GET" ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sample) });
    const answer = await res.json();
    if (res.status !== 200) problems.push(`live call answered ${res.status}`);
    const paths = [...Object.values(map.output).map((o) => o.path), ...Object.values(y.semantics.signal_mapping)];
    for (const p of paths) if (at(answer, p) === undefined) problems.push(`path ${p} is absent from the live answer`);
  }
  console.log(`${name}: ${problems.length ? "PROBLEMS" : "ok"}  schemas=${y.input_schema && y.output_schema ? "both" : "none"}  sha256=${createHash("sha256").update(bytes).digest("hex")}  ${bytes.length} bytes`);
  for (const p of problems) console.log(`  - ${p}`);
  bad += problems.length;
}
process.exitCode = bad ? 1 : 0;
