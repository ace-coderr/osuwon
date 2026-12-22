// Asks our Extract miner to read the passage round each quoted sentence, and saves what it named. No page text is kept.
import { readFileSync, writeFileSync } from "node:fs";
import { flat, pageText } from "./check.mjs";

const ids = ["ww-relex", "ww-pinelabs", "ww-inghams", "edv-ww", "ap-telstra", "ap-qantas", "nab-ap", "bun-tcs", "ap-microsoft", "bun-mirakl"];
const { links } = JSON.parse(readFileSync(new URL("../../miners/osuwon-footing/src/links.json", import.meta.url), "utf8"));
const out = [];
for (const id of ids) {
  const link = links.find((l) => l.id === id);
  const text = (await pageText(link.url)).replace(/\s+/g, " ");
  const low = flat(text);
  const at = Math.max(0, low.indexOf(flat(link.quote)));
  const passage = low.length ? text.slice(Math.max(0, Math.round((at / low.length) * text.length) - 900), Math.round((at / low.length) * text.length) + 900) : "";
  const res = await fetch("https://osuwon-extract.ace-won.workers.dev/extract", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ content: passage, fields: "supplier, customer, what is supplied" }), signal: AbortSignal.timeout(60_000) });
  const body = await res.json();
  out.push({ id, expected: { supplier: link.supplier, customer: link.customer, supplies: link.supplies }, passage_holds_quote: flat(passage).includes(flat(link.quote)), status: res.status, got: body.result?.fields ?? null, error: body.error?.code });
  console.log(id, res.status, out.at(-1).passage_holds_quote, JSON.stringify(out.at(-1).got ?? out.at(-1).error));
}
writeFileSync(new URL("./extract-try.json", import.meta.url), JSON.stringify({ run_at: new Date().toISOString(), miner: "osuwon-extract, direct endpoint", cases: out }, null, 1) + "\n");
