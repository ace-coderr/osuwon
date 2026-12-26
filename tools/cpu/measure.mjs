// Processing time of the live Workers, read from `wrangler tail`. 30 requests per miner, the last two at the
// largest input allowed. Usage: node tools/cpu/measure.mjs [miner ...]   (needs a wrangler login)
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const fill = (unit, n) => unit.repeat(Math.ceil(n / unit.length)).slice(0, n);
const json = (name) => JSON.parse(readFileSync(new URL(`tools/node-check/cases/${name}.json`, root), "utf8")).cases.map((c) => c.params);
const cycle = (list, n) => Array.from({ length: n }, (_, i) => list[i % list.length]);
const CVES = process.env.CVES?.split(" ") ?? "CVE-2021-44228 CVE-2024-3094 CVE-2014-0160 CVE-2017-0144 CVE-2017-5753 CVE-2016-5195 CVE-2023-44487 CVE-2022-22965 CVE-2023-4863 CVE-2014-6271 CVE-2019-0708 CVE-2021-34527 CVE-2022-0847 CVE-2018-7600 CVE-2023-34362".split(" ");
const N = Number(process.env.N ?? 30);

const short = {
  "osuwon-covenant": ["The Supplier shall deliver 50 chairs by 1 March 2027.", "The Buyer shall pay USD 400 within 30 days of delivery."].map((contract) => ({ contract })),
  "osuwon-extract": [{ content: "Receipt: Corner Cafe 04/05/2026 Tea 2.00 Total 2.00", fields: "merchant, date, total" }, { content: "Invoice No: A-77 from Kola Ltd, total USD 90.00", fields: "invoice number, vendor, total" }],
  "osuwon-classify": json("osuwon-classify"),
};
const largest = {
  "osuwon-covenant": { contract: fill("The Vendor shall deliver report 7 by 1 November 2026 for USD 5,000. ", 12000) },
  "osuwon-extract": { content: fill("Order 1 May 2026 total USD 1,000.00 to vendor@example.com, call +234 803 555 0147. ", 12000), fields: "total, date, email, phone, vendor" },
  "osuwon-classify": { text: fill("I was charged twice and the app shows an error at login. ", 8000), categories: "billing, technical, account issue" },
};
// Long contracts of two other shapes: many different duties (read by rule), and few duties in long prose (read by the model).
const numbered = (one) => {
  let text = "";
  for (let i = 1; text.length + one(i).length < 11900; i++) text += one(i);
  return { contract: text };
};
const manyDuties = numbered((i) => `${i}. The Contractor shall complete work package ${i} by ${1 + (i % 28)} March 2027 and the Client shall pay USD ${1000 + i} within 30 days of acceptance. `);
const longProse = numbered((i) => `${i}. The Supplier shall deliver report ${i} by 1 November 2026${", with every supporting schedule and annex described in the statement of work and any later change to it".repeat(9)}. `);
const PATHS = { "osuwon-covenant": "/audit", "osuwon-extract": "/extract", "osuwon-classify": "/classify", "osuwon-cve": "/cve", "osuwon-threat": "/threat", "osuwon-url": "/url-scan", "osuwon-cert": "/cert", "osuwon-krona": "/krona", "osuwon-footing": "/footing", "osuwon-reserve": "/reserve", "osuwon-gridprice": "/gridprice", "osuwon-travel": "/travel", "osuwon-currency": "/currency", "osuwon-knowledge": "/knowledge", "osuwon-weather": "/weather", "osuwon-sla": "/sla" };
// The two no-AI miners: a mix of every kind of question they answer, then the two longest inputs they accept.
const threatMix = ["8.8.8.8", "185.220.101.4", "malware.wicar.org", "wikipedia.org", "CVE-2021-44228", "CVE-2024-3094", "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f", "66.132.195.96", "https://github.com/a/b", "9.9.9.9", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "CVE-2023-4863", "192.168.1.1", "python.org"].map((indicator) => ({ indicator }));
const urlMix = ["https://www.google.com/", "http://malware.wicar.org/data/eicar.com", "https://example.com/", "https://secure.eicar.org/eicar.com", "http://211.253.9.49/x.bin", "https://www.wikipedia.org/", "http://paypal.com@example.net/login", "https://github.com/", "http://8.8.8.8/", "https://www.python.org/downloads/"].map((url) => ({ url }));

// Short and long certificate chains; the two "largest" are certificates with very many names.
const certMix = ["google.com", "github.com", "expired.badssl.com", "self-signed.badssl.com", "www.kernel.org", "www.sqlite.org", "www.debian.org", "lwn.net", "www.mozilla.org", "expired-rsa-ev.ssl.com", "incomplete-chain.badssl.com", "www.freebsd.org", "wrong.host.badssl.com", "untrusted-root.badssl.com"].map((host) => ({ host }));
const kronaMix = ["SEK", "USD/SEK", "sek", "SEK/USD", "EUR"].map((currency) => ({ currency }));

async function measure(name) {
  const bin = fileURLToPath(new URL("node_modules/wrangler/bin/wrangler.js", root));
  const tail = spawn(process.execPath, [bin, "tail", name, "--format", "json"], { env: { ...process.env, CI: "1", WRANGLER_HIDE_BANNER: "true" } });
  let out = "";
  tail.stdout.on("data", (d) => (out += d));
  await sleep(12_000);
  const pages = ["Contract", "Nigeria", "Python_(programming_language)", "Invoice", "Lagos"].map((p) => ({ content: `https://en.wikipedia.org/wiki/${p}`, fields: "title, date" }));
  const footingMix = [{ name: "example.com", record_type: "MX" }, { name: "iana.org", record_type: "AAAA" }, { domains: "woolworths.com.au,bunnings.com.au" }, { domains: "nab.com.au", provider: "Microsoft" }, { domains: "coles.com.au,telstra.com.au,qantas.com", provider: "Akamai", duration: "7d" }, { organisation: "Telstra" }, { organisation: "Microsoft" }];
  const noAi = { "osuwon-footing": [...cycle(footingMix, 28), { domains: "woolworths.com.au,auspost.com.au,nab.com.au,bunnings.com.au,homeaffairs.gov.au,coles.com.au" }, { domains: "woolworths.com.au,auspost.com.au,nab.com.au,bunnings.com.au,homeaffairs.gov.au,coles.com.au", provider: "Microsoft", duration: "30d" }], "osuwon-cert": [...cycle(certMix, 28), { host: "1000-sans.badssl.com" }, { host: "www.wikipedia.org" }], "osuwon-krona": [...cycle(kronaMix, 28), { currency: "S".repeat(40) }, { currency: "SEK" }], "osuwon-threat": [...cycle(threatMix, 28), { indicator: "a".repeat(1990) + ".com" }, { indicator: "http://" + "a".repeat(60) + ".com/" + "x".repeat(1900) }], "osuwon-url": [...cycle(urlMix, 28), { url: "https://example.com/" + "x".repeat(3900) }, { url: "http://" + "a".repeat(60) + ".example.com/" + "y".repeat(3800) }] };
  // The third batch: the questions of its first cases, then the two longest inputs each accepts.
  const cases = (file) => JSON.parse(readFileSync(new URL(`tools/unseen-f/${file}.json`, root), "utf8")).map((c) => c.params);
  const longest = { reserve: { asset: fill("wrapped bitcoin ", 300) }, gridprice: { node_or_zone: fill("NP15 ", 100) }, travel: { route_or_flight: fill("ATL JFK Boston ", 300) }, currency: { from_currency: fill("US dollar ", 120), to_currency: fill("Nigerian naira ", 120) }, knowledge: { question: fill("How do I register a Telegraph miner and pay the bond for each intent? ", 1000) } };
  for (const [key, big] of Object.entries(longest)) noAi[`osuwon-${key}`] ??= [...cycle(cases(key), 28), big, big];
  // Weather and SLA, after their coverage changes: the questions of their two newest case sets.
  for (const key of ["weather", "sla"]) {
    const sets = [4, 5].flatMap((n) => JSON.parse(readFileSync(new URL(`tools/unseen-e/${key}-${n}.json`, root), "utf8")).map((c) => c.ask));
    noAi[`osuwon-${key}`] ??= cycle(sets, 30);
  }
  const requests = noAi[name] ?? (process.env.LINK ? pages : name === "osuwon-cve" ? cycle(CVES, N).map((cve_id) => ({ cve_id })) : name === "osuwon-covenant" ? [...cycle(short[name], 26), largest[name], largest[name], manyDuties, longProse] : [...cycle(short[name], 28), largest[name], largest[name]]);
  const statuses = {};
  const errors = [];
  for (const [i, params] of requests.entries()) {
    const url = `https://${name}.ace-won.workers.dev${PATHS[name]}`;
    const big = name !== "osuwon-cve" && i >= (name === "osuwon-covenant" ? 26 : 28) && !(name in noAi && i < 28);
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-measure": big ? "largest" : "normal" }, body: JSON.stringify(params), signal: AbortSignal.timeout(90_000) });
      const body = await res.json();
      statuses[res.status] = (statuses[res.status] ?? 0) + 1;
      if (!res.ok) errors.push(`${i + 1}: ${body.error?.code} ${body.error?.message}`);
    } catch (error) {
      statuses.lost = (statuses.lost ?? 0) + 1;
    }
    await sleep(name === "osuwon-cve" ? (i < 15 ? 6500 : 500) : name in noAi ? 700 : 1500);
  }
  await sleep(10_000);
  try {
    execFileSync("taskkill", ["/T", "/F", "/PID", String(tail.pid)], { stdio: "ignore" });
  } catch {
    tail.kill();
  }

  // The stream is a run of pretty-printed JSON objects; take each top-level one.
  const events = [];
  for (let i = 0, depth = 0, start = -1, quoted = false; i < out.length; i++) {
    const c = out[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = depth > 0;
    else if (c === "{") {
      if (depth++ === 0) start = i;
    } else if (c === "}" && depth > 0 && --depth === 0) {
      try {
        events.push(JSON.parse(out.slice(start, i + 1)));
      } catch {}
    }
  }
  const mine = events.filter((e) => typeof e.cpuTime === "number" && e.event?.request?.url?.includes(PATHS[name]));
  const times = mine.map((e) => e.cpuTime).sort((a, b) => a - b);
  const at = (q) => times[Math.min(times.length - 1, Math.ceil(q * times.length) - 1)] ?? null;
  const big = mine.filter((e) => e.event.request.headers?.["x-measure"] === "largest").map((e) => e.cpuTime);
  const outcomes = {};
  for (const e of mine) outcomes[e.outcome] = (outcomes[e.outcome] ?? 0) + 1;
  const inOrder = [...mine].sort((a, b) => a.eventTimestamp - b.eventTimestamp).map((e) => e.cpuTime);
  return { name, in_order_ms: inOrder, measured_at: new Date().toISOString(), sent: requests.length, events: times.length, p50: at(0.5), p95: at(0.95), max: at(1), largest_input_ms: big, statuses, outcomes, errors };
}

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PATHS);
const results = await Promise.all(names.map(measure));
mkdirSync(new URL("tools/cpu/results/", root), { recursive: true });
for (const r of results) {
  writeFileSync(new URL(`tools/cpu/results/${r.name}${process.env.LINK ? "-link" : ""}.json`, root), JSON.stringify(r, null, 1) + "\n");
  console.log(JSON.stringify(r));
}
