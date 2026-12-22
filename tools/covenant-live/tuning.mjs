// The 27 contracts already used, for tuning the risk judge: the 12 of contracts.test.ts and the 15 of the first unseen run.
// Nothing here is from the evaluation pool.
import { readFileSync } from "node:fs";
import { CONTRACTS as FIFTEEN } from "./blind-22dec.mjs";

const source = readFileSync(new URL("../../miners/osuwon-covenant/test/contracts.test.ts", import.meta.url), "utf8");
const from = source.indexOf("[\n", source.indexOf("const CONTRACTS"));
const TWELVE = new Function(`return ${source.slice(from, source.indexOf("\n];", from) + 3)}`)();

export const CONTRACTS = [...TWELVE, ...FIFTEEN];
