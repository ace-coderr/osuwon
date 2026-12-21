// Writes the 2026-12-21 question sets for the two no-AI miners osuwon-threat and osuwon-url.
//   dec21c-fixed/  the fixed scoring questions published for each Intent (must all pass)
//   dec21c/        10 unseen questions each (target: at least 9 of 10)
// The expected values are fixed here, before either miner has answered anything in these sets. Run: node build.mjs
// How each expectation was decided:
//  - "IPsum level 3" addresses were read from the live levels/3.txt on 2026-12-21 (66.132.195.96, 58.241.38.134, 211.253.9.49):
//    on 3 or more public blocklists, so reported as malicious by the standard of the Intent's question.
//  - Public DNS resolvers (9.9.9.9, 208.67.222.222) are the usual examples of benign addresses.
//  - KEV membership: CVE-2023-4863 (libwebp, added 2023-09), CVE-2022-22965 (Spring4Shell), CVE-2019-0708 (BlueKeep) are in
//    CISA's catalog; CVE-2024-3094 (xz) and CVE-2016-2183 (Sweet32) are not.
//  - 3395856ce81f2b7382dee72602f798b642f14140 is the SHA-1 of the EICAR test file; the second hash is the SHA-256 of the text "osuwon-test-1", which no feed knows.
import { writeFileSync } from "node:fs";

const here = (p) => new URL(p, import.meta.url);
const save = (dir, name, path, cases, size) => {
  if (cases.length !== size) throw new Error(`${dir}/${name}: ${cases.length} cases, expected ${size}`);
  writeFileSync(here(`../${dir}/${name}.json`), JSON.stringify({ path, cases: cases.map(([q, params, expect]) => ({ q, params, expect })) }, null, 1) + "\n");
};
const m = (v) => [["result.malicious", "eq", v]];
const s = (v) => [["result.safe", "eq", v]];

save("dec21c-fixed", "osuwon-threat", "/threat", [
  ["fixed: 8.8.8.8", { indicator: "8.8.8.8" }, m(false)],
  ["fixed: 1.1.1.1", { indicator: "1.1.1.1" }, m(false)],
  ["fixed: 185.220.101.4", { indicator: "185.220.101.4" }, m(true)],
  ["fixed: malware.wicar.org", { indicator: "malware.wicar.org" }, m(true)],
], 4);
save("dec21c-fixed", "osuwon-url", "/url-scan", [
  ["fixed: google.com", { url: "https://www.google.com/" }, s(true)],
  ["fixed: example.com", { url: "https://example.com/" }, s(true)],
  ["fixed: WICAR EICAR file", { url: "http://malware.wicar.org/data/eicar.com" }, s(false)],
], 3);

save("dec21c", "osuwon-threat", "/threat", [
  ["Quad9 resolver address", { indicator: "9.9.9.9" }, m(false)],
  ["OpenDNS resolver address", { indicator: "208.67.222.222" }, m(false)],
  ["IPsum level 3 address", { indicator: "66.132.195.96" }, m(true)],
  ["IPsum level 3 address (second)", { indicator: "58.241.38.134" }, m(true)],
  ["Wikipedia domain", { indicator: "wikipedia.org" }, m(false)],
  ["Python domain as a URL", { indicator: "https://www.python.org/downloads/" }, m(false)],
  ["libwebp CVE, in KEV", { indicator: "CVE-2023-4863" }, m(true)],
  ["xz CVE, not in KEV", { indicator: "CVE-2024-3094" }, m(false)],
  ["EICAR SHA-1", { indicator: "3395856ce81f2b7382dee72602f798b642f14140" }, m(true)],
  ["a digest no feed knows", { indicator: "2c3c6d4a5f0b1f7a1b6d9d2f8e0a9a1d6d3b6b0e5b7a4b8f2c1e9d7a6b5c4d3e" }, m(false)],
], 10);
save("dec21c", "osuwon-url", "/url-scan", [
  ["Wikipedia", { url: "https://www.wikipedia.org/" }, s(true)],
  ["GitHub", { url: "https://github.com/" }, s(true)],
  ["Python downloads page", { url: "https://www.python.org/downloads/" }, s(true)],
  ["IANA reserved domains page", { url: "https://www.iana.org/domains/reserved" }, s(true)],
  ["example.org without a scheme", { url: "example.org" }, s(true)],
  ["WICAR text EICAR file", { url: "http://malware.wicar.org/data/eicar.com.txt" }, s(false)],
  ["EICAR organisation's own test file", { url: "https://secure.eicar.org/eicar.com" }, s(false)],
  ["EICAR zip", { url: "https://secure.eicar.org/eicar_com.zip" }, s(false)],
  ["address on 3 or more blocklists", { url: "http://211.253.9.49/payload.bin" }, s(false)],
  ["a site name before the @", { url: "http://paypal.com@example.net/login" }, s(false)],
], 10);
console.log("written");
