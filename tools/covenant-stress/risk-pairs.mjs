// The risk call now also asks which sentence reports on which duty, when the text reports anything. This checks that the
// same risks are still found: eight contracts that carry both a report and one real risk (or none), live code and new.
//   node tools/covenant-stress/risk-pairs.mjs <live src folder> <model pass-through address>
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [, , liveSrc, proxy] = process.argv;
const AI = { run: async (model, inputs) => (await (await fetch(proxy, { method: "POST", body: JSON.stringify({ model, inputs }) })).json()).reply };
const load = async (src) => (await import(pathToFileURL(path.resolve(src, "index.ts")).href)).default;
const miners = { live: await load(liveSrc), new: await load(fileURLToPath(new URL("../../miners/osuwon-covenant/src", import.meta.url))) };
console.warn = () => {};

const record = "The Installer fitted the pump on 3 March 2026. The Owner paid GBP 500 on 9 March 2026.";
const duties = "The Installer shall fit the pump by 5 March 2026. The Owner shall pay GBP 500 within 14 days of fitting.";
const CASES = [
  ["indemnity without limit", "unlimited", "The Owner shall indemnify the Installer against all claims without any limit."],
  ["renews by itself", "high", "This agreement renews automatically for 24 months unless the Owner gives 6 months notice."],
  ["one side ends it", "high", "The Installer may end this agreement at any time without notice, and the Owner may not."],
  ["late interest", "high", "Late payments bear interest at 8% a month."],
  ["money kept", "high", "All sums paid are non-refundable even if the Installer cancels."],
  ["ban on others", "high", "The Owner shall not use any other installer for five years."],
  ["cap with an exception", "unlimited", "The Owner's liability is capped at GBP 1,000, except for damage to equipment, for which there is no limit."],
  ["no risk", "low", "Each party shall keep the other informed of progress."],
];

let n = 0;
const count = { live: 0, new: 0 };
for (const [name, level, clause] of CASES) {
  const got = {};
  for (const [which, miner] of Object.entries(miners)) {
    const res = await miner.fetch(new Request("https://m.test/audit", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": `203.0.113.${++n}` }, body: JSON.stringify({ contract: `${duties} ${clause} ${record}` }) }), { AI, NOW: () => new Date("2026-12-23T12:00:00Z") });
    got[which] = (await res.json()).result.risk?.level ?? "not assessed";
    if (got[which] === level) count[which]++;
  }
  process.stdout.write(`${name}: expected ${level}, live ${got.live}, new ${got.new}\n`);
}
process.stdout.write(`${JSON.stringify(count)} of ${CASES.length}\n`);
