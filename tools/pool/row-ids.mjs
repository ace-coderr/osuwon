// Writes pool/row-ids.json: one id per question row, with no content. The id is the row hash the node shows, computed by
// the documented rule (Anjoman, "Contribute Evaluation Data"): Keccak-256 of the compact JSON {prompt, chosen, rejected,
// truth}, each text NFC-normalised with whitespace collapsed and ends trimmed, escaped as Go's encoding/json does.
//   node tools/pool/row-ids.mjs            reads the rows from the private folder (see paths.py)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const privateDir = process.env.OSUWON_PRIVATE ?? join(root, "..", "osuwon-private");
const INTENTS = ["CVE_LOOKUP_CVSS", "CONTRACT_OBLIGATION_AUDIT_GENERAL", "CODE_PATCH_VERIFY_GENERAL", "CONTENT_EXTRACTION_GENERAL", "TEXT_CLASSIFICATION_GENERAL", "REGRESSION_VERIFY_GENERAL", "CODE_REVIEW_GENERAL"];
const clean = (s) => s.normalize("NFC").replace(/[\s\u0085]+/g, " ").trim();
const goJson = (v) => JSON.stringify(v).replace(/[<>&\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

const out = {};
for (const intent of INTENTS) {
  const rows = readFileSync(join(privateDir, "pool", intent, "upload.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  out[intent] = rows.map((r) => "0x" + bytesToHex(keccak_256(utf8ToBytes(goJson({ prompt: clean(r.prompt), chosen: clean(r.chosen), rejected: clean(r.rejected), truth: clean(r.truth) })))));
}
writeFileSync(join(root, "pool", "row-ids.json"), JSON.stringify(out, null, 1) + "\n");
console.log(Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join("\n"), "\ntotal", Object.values(out).flat().length);
