// Times the miner's own work: the resolver's replies are recorded once and replayed, so no waiting is counted.
import worker from "../../miners/osuwon-footing/src/index.ts";

const store = new Map();
const FETCHER = async (url, init) => {
  if (!store.has(url)) { const r = await fetch(url, init); store.set(url, await r.text()); }
  return new Response(store.get(url), { status: 200 });
};
const six = "domains=woolworths.com.au,auspost.com.au,nab.com.au,bunnings.com.au,homeaffairs.gov.au,coles.com.au";
for (const q of ["name=example.com&record_type=MX", "domains=nab.com.au", six, `${six}&provider=Microsoft`, `${six}&provider=Akamai&duration=7d`]) {
  const run = async () => (await worker.fetch(new Request(`https://x/footing?${q}`), { FETCHER, NODE_IPS: "unknown" })).text();
  const size = (await run()).length;
  for (let i = 0; i < 30; i++) await run();
  const t = process.cpuUsage();
  for (let i = 0; i < 100; i++) await run();
  const u = process.cpuUsage(t);
  console.log(`${((u.user + u.system) / 100000).toFixed(2)} ms  ${size} bytes  ${q.slice(0, 40)}...${q.slice(-28)}`);
}
