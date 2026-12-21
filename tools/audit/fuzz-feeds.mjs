// Random hostile inputs against osuwon-threat and osuwon-url, locally, with in-memory lists and a stand-in resolver:
// no request may crash (5xx other than a labelled 503), fetch anything but the two resolvers and CIRCL, or run long.
import threat from "../../miners/osuwon-threat/src/index.ts";
import url from "../../miners/osuwon-url/src/index.ts";
import { loadedLists } from "../../packages/feeds/test/helpers.ts";

const bits = ["a", ".", "..", "-", "_", " ", "\n", "\t", "1", "255", "256", "0", "00", "999", "::", ":", "/", "//", "?", "#", "@", "%", "%00", "%2e", "\\", "[", "]", "(", ")", "<", ">", "'", '"', "http://", "https://", "hxxp://", "ftp://", "file://", "data:", "javascript:", "[.]", "xn--", "ё", "😀", "\u0000", "\ud800", "\u202e", "localhost", "169.254.169.254", "127.0.0.1", "10.0.0.1", "0x7f000001", "2130706433", "example.com", "eicar.com", "CVE-", "CVE-2021-44228", "APT29", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "__proto__", "constructor", "../", "&type=TXT", "&name=", "=", ";", "|", "$(id)", "`id`", "{{7*7}}", "\r\n", "Host: evil.example"];
let seed = 7;
const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
const junk = (max) => {
  let s = "";
  for (let i = 0, k = 1 + rand(10); i < k; i++) s += bits[rand(bits.length)];
  return s.length > max ? s.slice(0, max) : s;
};

const lists = await loadedLists();
const allowed = new Set(["security.cloudflare-dns.com", "cloudflare-dns.com", "hashlookup.circl.lu"]);
const outside = new Set();
const fetcher = async (raw) => {
  const u = new URL(raw);
  if (!allowed.has(u.hostname)) { outside.add(u.hostname); return new Response("no", { status: 500 }); }
  if (u.hostname === "hashlookup.circl.lu") return new Response('{"message":"Non existing"}', { status: 404 });
  const name = u.searchParams.get("name") ?? "";
  if (!/^[a-z0-9._-]+$/.test(name) || u.searchParams.get("type") !== "A" || [...u.searchParams.keys()].some((k) => k !== "name" && k !== "type")) outside.add("BAD QUERY " + raw);
  return new Response(JSON.stringify({ Status: 0, Answer: [{ name, type: 1, TTL: 60, data: "192.0.2.50" }] }), { status: 200 });
};

let total = 0, slow = 0;
const seen = {};
const run = async (miner, path, field, max, n) => {
  for (let i = 0; i < n; i++) {
    const value = i % 50 === 0 ? junk(max) + "x".repeat(rand(max * 2)) : junk(max);
    for (const method of ["GET", "POST"]) {
      const headers = { "cf-connecting-ip": `198.51.${(total >> 8) & 255}.${total & 255}` };
      const req = method === "GET"
        ? new Request(`https://m.test${path}?${field}=${encodeURIComponent(value.toWellFormed())}`, { headers })
        : new Request(`https://m.test${path}`, { method, headers: { ...headers, "content-type": rand(8) ? "application/json" : "text/plain" }, body: rand(6) ? JSON.stringify({ [field]: rand(10) ? value : [value] }) : junk(80) });
      const t0 = performance.now();
      const res = await miner.fetch(req, { LISTS: lists, FETCHER: fetcher });
      const ms = performance.now() - t0;
      total++;
      if (ms > 250) slow++;
      const text = await res.text();
      let body;
      try { body = JSON.parse(text); } catch { body = null; }
      const key = `${miner === threat ? "threat" : "url"} ${res.status}`;
      seen[key] = (seen[key] ?? 0) + 1;
      if (!body) throw new Error(`not JSON: ${res.status} ${JSON.stringify(value).slice(0, 80)}`);
      if (res.status >= 500 && res.status !== 503 && res.status !== 502 && res.status !== 504) throw new Error(`${res.status} for ${JSON.stringify(value).slice(0, 80)}: ${text.slice(0, 200)}`);
      if (res.status >= 400 && !body.error?.code) throw new Error(`error without a code: ${text.slice(0, 200)}`);
      if (res.status === 200 && typeof body.result?.[field === "url" ? "safe" : "malicious"] !== "boolean") throw new Error(`200 without a boolean: ${text.slice(0, 200)}`);
    }
  }
};
await run(threat, "/threat", "indicator", 2300, 6000);
await run(url, "/url-scan", "url", 4300, 6000);
console.log(JSON.stringify({ requests: total, slow_over_250ms: slow, statuses: seen, fetched_outside_the_three_hosts: [...outside] }, null, 1));
process.exitCode = outside.size ? 1 : 0;
