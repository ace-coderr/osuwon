// Signs and uploads pool rows in small batches, checking the status after each one, and stops at the first problem.
//   node tools/pool/submit.mjs <INTENT> [--batch 20] [--from 0] [--count 20] [--file upload.jsonl] [--send]
// Without --send nothing leaves the machine: it prints each batch's size and body hash.
// The signing key is read from the wallet file at run time and is never printed or written anywhere.
import { readFileSync, appendFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { addressOf, loadWallet, signMessage } from "./sign.mjs";

const NODE = "https://devnode.telegraphprotocol.com";
const CHAIN_ID = 11155111;
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const intent = args[0];
const opt = (name, fallback) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : fallback);
const send = args.includes("--send");
const file = args.includes("--file") ? args[args.indexOf("--file") + 1] : "upload.jsonl";
// OSUWON_QUIET: the node's errors can echo parts of a row, so print only counts and error codes and write no log here.
const quiet = Boolean(process.env.OSUWON_QUIET);
const code = (text) => String(text).split(":").slice(0, 2).join(":").slice(0, 60);
const counts = (r) => ({ code: r.code, error: r.error && code(r.error), received: r.received, accepted: r.accepted, duplicate: r.duplicate, rejected: r.rejected, errors: r.errors?.map(code), state_counts_of_intent: r.state_counts });
const batchSize = opt("--batch", 20);
const from = opt("--from", 0);
// Question rows live in a private folder outside the repository; truth-source descriptors stay in it.
const privateDir = process.env.OSUWON_PRIVATE ?? join(root, "..", "osuwon-private");
const own = join(root, "pool", intent, file);
// OSUWON_ROWS names another folder of <INTENT>/<file> to send from (a later round); OSUWON_LOG another upload log.
const rowsDir = process.env.OSUWON_ROWS ?? join(privateDir, "pool");
const lines = readFileSync(existsSync(own) ? own : join(rowsDir, intent, file), "utf8").split("\n").filter(Boolean);
const to = Math.min(lines.length, from + opt("--count", lines.length));
const wallet = loadWallet();
if (addressOf(wallet.privateKey).toLowerCase() !== wallet.address.toLowerCase()) throw new Error("wallet file: key does not match its address");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(join(root, "evidence"), { recursive: true });
const log = process.env.OSUWON_LOG ?? join(root, "evidence", "pool-submissions.jsonl");

async function mine() {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const res = await fetch(`${NODE}/api/evalpool/submissions/mine?submitter=${wallet.address}&intent_id=${intent}&limit=500&offset=${offset}`);
    const page = (await res.json()).rows ?? [];
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}

console.log(`${intent}: rows ${from}..${to - 1} of ${lines.length}, batches of ${batchSize}, submitter ${wallet.address}, ${send ? "SENDING" : "dry run"}`);
for (let start = from; start < to; start += batchSize) {
  const part = lines.slice(start, Math.min(start + batchSize, to));
  const body = part.join("\n") + "\n";
  const sha = createHash("sha256").update(body).digest("hex");
  if (!send) { console.log(`batch ${start}-${start + part.length - 1}: ${part.length} rows, ${Buffer.byteLength(body)} bytes, sha256 ${sha}`); continue; }
  const before = (await mine()).length;
  const nonce = randomBytes(16).toString("hex");
  const message = ["Telegraph eval-pool submission v1", `intent_id: ${intent}`, `body_sha256: ${sha}`, `nonce: ${nonce}`, `chain_id: ${CHAIN_ID}`].join("\n");
  const res = await fetch(`${NODE}/api/evalpool/submissions?intent_id=${intent}&submitter=${wallet.address}`, {
    method: "POST",
    headers: { "content-type": "application/x-ndjson", "x-evalpool-signature": signMessage(wallet.privateKey, message), "x-evalpool-nonce": nonce },
    body,
  });
  const reply = await res.json().catch(() => ({}));
  console.log(`batch ${start}-${start + part.length - 1}: HTTP ${res.status}`, JSON.stringify(quiet ? counts(reply) : reply));
  if (!quiet) appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), intent, from: start, rows: part.length, sha256: sha, http: res.status, reply }) + "\n");
  if (res.status !== 200 || reply.rejected || reply.duplicate || (reply.errors?.length ?? 0) || reply.accepted !== part.length) { console.log("STOP: the batch was not fully accepted."); process.exit(1); }
  // the node checks each row after the upload; give it a moment, then look at the states of this batch
  let states = {};
  for (let wait = 0; wait < 6; wait++) {
    await sleep(10_000);
    const rows = (await mine()).slice(0, reply.accepted);
    states = {};
    for (const r of rows) states[`${r.status}${r.reason_code ? ":" + r.reason_code : ""}`] = (states[`${r.status}${r.reason_code ? ":" + r.reason_code : ""}`] ?? 0) + 1;
    if (!states.quarantine || Object.keys(states).some((k) => k.startsWith("rejected"))) break;
  }
  console.log("  states of the newest", reply.accepted, "rows:", JSON.stringify(states), `(rows on record before this batch: ${before})`);
  if (Object.keys(states).some((k) => k.startsWith("rejected") || k.startsWith("superseded"))) { console.log("STOP: fix the reason above before sending more."); process.exit(1); }
}
