// Asks the deployed Mailguard about 20 real domains and checks each answer against a second resolver, Google's, asked at
// the same time: node tools/mailguard/domains.mjs [out.json]
import { writeFileSync } from "node:fs";

const CASES = [
  ["google.com", "SPF"], ["google.com", "DMARC"], ["microsoft.com", "MX"], ["apple.com", "TXT"], ["github.com", "SPF"],
  ["amazon.com", "DMARC"], ["cloudflare.com", "MX"], ["bbc.co.uk", "DMARC"], ["gov.uk", "SPF"], ["paypal.com", "DMARC"],
  ["example.com", "MX"], ["example.com", "SPF"], ["wikipedia.org", "MX"], ["mit.edu", "DMARC"], ["iana.org", "SPF"],
  // Missing records, and a subdomain with none of its own.
  ["neverssl.com", "DMARC"], ["neverssl.com", "MX"], ["mail.google.com", "DMARC"], ["www.iana.org", "SPF"],
  // A domain that does not exist.
  ["osuwon-no-such-domain-25dec.com", "MX"],
];
const KIND = { SPF: /^v=spf1(\s|$)/i, DMARC: /^v=DMARC1(\s*;|\s*$)/i };
const NUMBER = { MX: 15, TXT: 16 };

async function independent(domain, type) {
  const name = type === "DMARC" ? `_dmarc.${domain}` : domain;
  const ask = type in KIND ? "TXT" : type;
  const body = await (await fetch(`https://dns.google/resolve?name=${name}&type=${ask}`)).json();
  const data = (body.Answer ?? []).filter((a) => a.type === NUMBER[ask]).map((a) => a.data.replace(/^"|"$/g, "").replace(/" "/g, ""));
  return { lookup_ok: body.Status === 0, present: data.filter((d) => !KIND[type] || KIND[type].test(d)).length > 0 };
}

const rows = [];
for (const [domain, type] of CASES) {
  const [expected, res] = await Promise.all([independent(domain, type), fetch(`https://osuwon-mailguard.ace-won.workers.dev/mailguard?domain=${domain}&record_type=${type}`)]);
  const r = (await res.json()).result;
  const got = { status: res.status, lookup_ok: r?.lookup_ok ?? null, present: (r?.records?.length ?? 0) > 0, reason: r?.reason ?? null };
  const sentence = `The ${type} lookup for ${domain} ${expected.lookup_ok ? "succeeded" : "did not succeed"} (`;
  const pass = got.lookup_ok === expected.lookup_ok && got.present === expected.present && Boolean(got.reason?.startsWith(sentence));
  rows.push({ domain, record_type: type, pass, expected, got });
  console.log(pass ? "pass" : "FAIL", domain, type, got.status, got.reason?.slice(0, 150));
  await new Promise((done) => setTimeout(done, 2500));
}
const out = { run_at: new Date().toISOString(), passed: rows.filter((r) => r.pass).length, cases: rows.length, rows };
console.log(`${out.passed}/${out.cases}`);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out, null, 1) + "\n");
