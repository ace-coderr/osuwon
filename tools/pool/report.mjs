// Read-only: counts this contributor's pool rows per Intent and state (with reason codes) from the devnode.
//   node tools/pool/report.mjs [--md]
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const NODE = "https://devnode.telegraphprotocol.com";
const address = JSON.parse(readFileSync(join(homedir(), ".telegraph", "wallet.json"), "utf8")).address; // public address only
const intents = ["CVE_LOOKUP_CVSS", "CODE_PATCH_VERIFY_GENERAL", "REGRESSION_VERIFY_GENERAL", "CODE_REVIEW_GENERAL", "CONTRACT_OBLIGATION_AUDIT_GENERAL", "CONTENT_EXTRACTION_GENERAL", "TEXT_CLASSIFICATION_GENERAL"];
const md = process.argv.includes("--md");
const lines = [];
let totals = { submitted: 0, eligible: 0, rejected: 0 };
for (const intent of intents) {
  const res = await fetch(`${NODE}/api/evalpool/submissions/mine?submitter=${address}&intent_id=${intent}&limit=5000`);
  const rows = (await res.json()).rows ?? [];
  const by = {};
  for (const r of rows) { const k = r.status + (r.reason_code ? `:${r.reason_code}` : ""); by[k] = (by[k] ?? 0) + 1; }
  const st = await (await fetch(`${NODE}/api/evalpool/status?intent_id=${intent}`)).json();
  const eligible = by.eligible ?? 0;
  const rejected = Object.entries(by).filter(([k]) => k.startsWith("rejected")).map(([k, v]) => `${v} ${k.split(":")[1] ?? "rejected"}`).join(", ") || "0";
  const other = Object.entries(by).filter(([k]) => k !== "eligible" && !k.startsWith("rejected")).map(([k, v]) => `${v} ${k}`).join(", ") || "-";
  totals.submitted += rows.length; totals.eligible += eligible;
  lines.push({ intent, submitted: rows.length, eligible, other, rejected, pool: st.by_state?.eligible ?? 0, epoch: st.current_epoch, activeRows: st.active_snapshot?.rows ?? null });
}
if (md) {
  console.log("| Intent | Submitted | Eligible | Waiting (state) | Rejected (reason) | Pool eligible rows now |\n|---|---|---|---|---|---|");
  for (const l of lines) console.log(`| \`${l.intent}\` | ${l.submitted} | ${l.eligible} | ${l.other} | ${l.rejected} | ${l.pool} |`);
  console.log(`| **Total** | **${totals.submitted}** | **${totals.eligible}** | | | |`);
} else console.table(lines);
console.log(`\nsubmitter ${address}, epoch ${lines[0].epoch}, queried ${new Date().toISOString()}`);
