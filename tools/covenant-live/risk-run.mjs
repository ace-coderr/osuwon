// Asks a covenant Worker for the risk level of a set of contracts and counts the answers.
// Usage: node risk-run.mjs <contracts module> [base-url]. REVIEWER_KEY_FILE names a file holding the reviewer key, sent with each call.
// "Correct": the level given is exactly the one expected. "Caught": a contract expected to be risky was called high or unlimited.
// "Not assessed", or no answer, is neither.
import { readFileSync } from "node:fs";

const { CONTRACTS } = await import(process.argv[2]);
const base = process.argv[3] ?? "https://osuwon-covenant.ace-won.workers.dev";
const keyFile = process.env.REVIEWER_KEY_FILE;
const headers = { "content-type": "application/json", "user-agent": "osuwon-check", ...(keyFile && { "x-reviewer-key": readFileSync(keyFile, "utf8").trim() }) };

const rows = [];
for (const c of CONTRACTS) {
  let got = "not answered", detail = "";
  try {
    const res = await fetch(`${base}/audit`, { method: "POST", headers, body: JSON.stringify({ contract: c.text }), signal: AbortSignal.timeout(60_000) });
    const body = await res.json();
    if (body.result) {
      got = body.result.risk?.level ?? (/Risk: not assessed\./.test(body.result.summary) ? "not assessed" : "none stated");
      detail = (body.result.risk?.reasons ?? []).join(" | ");
    } else detail = `http ${res.status} ${body.error?.code}`;
  } catch (e) { detail = String(e?.name ?? e); }
  rows.push({ ...c, got });
  console.log(`${c.id.padEnd(30)} expected ${c.risk.padEnd(10)} got ${got.padEnd(12)} ${got === c.risk ? "" : "WRONG"}\n    ${detail}`);
  await new Promise((r) => setTimeout(r, 1100));
}
const risky = rows.filter((r) => r.risk !== "low"), low = rows.filter((r) => r.risk === "low");
const caught = risky.filter((r) => r.got === "high" || r.got === "unlimited").length;
console.log(`\nCORRECT ${rows.filter((r) => r.got === r.risk).length} of ${rows.length}`);
console.log(`RISKY CAUGHT ${caught} of ${risky.length}`);
console.log(`LOW CALLED LOW ${low.filter((r) => r.got === "low").length} of ${low.length}`);
console.log(`NOT ASSESSED OR UNANSWERED ${rows.filter((r) => !["low", "high", "unlimited"].includes(r.got)).length}`);
