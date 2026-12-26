// Writes miners/osuwon-unemployment/src/snapshot.ts: every country's series as the World Bank has it now. The miner asks the
// Bank first and uses this only when the Bank does not answer, saying so. Run now and then: node tools/unemployment/snapshot.mjs
import { writeFileSync } from "node:fs";

const url = "https://api.worldbank.org/v2/country/all/indicator/SL.UEM.TOTL.ZS?format=json&date=1991:2100&per_page=20000";
const [head, rows] = await (await fetch(url, { headers: { "user-agent": "osuwon-unemployment/1.0 github.com/ace-coderr/osuwon" }, signal: AbortSignal.timeout(120_000) })).json();
if (head.pages !== 1 || !rows?.length) throw new Error("the whole series did not come in one page");
const by = {};
for (const r of rows) if (typeof r.value === "number" && /^[A-Z0-9]{3}$/.test(r.countryiso3code)) (by[r.countryiso3code] ??= []).push(`${r.date}:${r.value}`);
if (Object.keys(by).length < 200) throw new Error(`only ${Object.keys(by).length} countries`);
const body = Object.keys(by).sort().map((k) => `  ${k}: "${by[k].sort().join(" ")}",`).join("\n");
writeFileSync(new URL("../../miners/osuwon-unemployment/src/snapshot.ts", import.meta.url),
  `// The World Bank's SL.UEM.TOTL.ZS as of ${head.lastupdated}, CC BY 4.0. Written by tools/unemployment/snapshot.mjs; do not edit by hand.\nexport const SNAPSHOT_DATE = "${head.lastupdated}";\nexport const SNAPSHOT: Readonly<Record<string, string>> = {\n${body}\n};\n`);
console.log(`${Object.keys(by).length} countries, data of ${head.lastupdated}`);
