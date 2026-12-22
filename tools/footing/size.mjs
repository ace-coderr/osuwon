// Sizes of real five-domain answers, part by part, with the resolver's replies kept in memory so each version is compared on the same data.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import worker from "../../miners/osuwon-footing/src/index.ts";

const file = process.argv[2];
const store = new Map(file && existsSync(file) ? Object.entries(JSON.parse(readFileSync(file, "utf8"))) : []);
const FETCHER = async (url, init) => {
  if (!store.has(url)) store.set(url, await (await fetch(url, init)).text());
  return new Response(store.get(url), { status: 200 });
};
const five = "domains=woolworths.com.au,auspost.com.au,nab.com.au,bunnings.com.au,homeaffairs.gov.au";
for (const q of [five, `${five}&provider=Microsoft`, `${five}&provider=Akamai&duration=7d`, `${five}&provider=Microsoft&duration=7d`]) {
  const body = await (await worker.fetch(new Request(`https://x/footing?${q}`), { FETCHER, NODE_IPS: "unknown" })).json();
  const n = (x) => JSON.stringify(x ?? "").length;
  console.log(n(body), q.slice(five.length) || "(footing)", JSON.stringify(Object.fromEntries(Object.entries(body.result).map(([k, v]) => [k, n(v)]).filter(([, v]) => v > 500))));
  if (body.result.organisations?.[0]?.records) console.log("   per organisation", JSON.stringify(Object.fromEntries(Object.keys(body.result.organisations[0]).map((k) => [k, body.result.organisations.reduce((a, o) => a + n(o[k]), 0)]).filter(([, v]) => v > 500))));
}
if (file) writeFileSync(file, JSON.stringify(Object.fromEntries(store)));
