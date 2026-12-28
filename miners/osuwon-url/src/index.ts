import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { unavailable } from "../../../packages/core/src/errors.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { checkDomain } from "../../../packages/feeds/src/doh.ts";
import { isReserved, parseIpv4 } from "../../../packages/feeds/src/ipv4.ts";
import type { KvStore } from "../../../packages/feeds/src/kv.ts";
import { ageHours, FEEDS, loadIpTable, loadMeta } from "../../../packages/feeds/src/lists.ts";
import { deceptiveUserinfo, eicarFile, hasPunycode, parseTarget } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
  /** The indexed IPsum table. A GitHub Actions job writes it (tools/feeds/refresh.mjs); this Worker only reads it. */
  LISTS?: KvStore;
}

interface Check {
  check: string;
  ran: boolean;
  flagged: boolean | null;
  detail: string;
}

const STALE_HOURS = 72;
/** An address behind a name is held to a higher bar than an address the caller typed: shared hosting makes a single hit weak. */
const LITERAL_MIN = 2;
const RESOLVED_MIN = 3;

const CLOUDFLARE: Source = {
  name: "Cloudflare 1.1.1.2 security DNS over HTTPS",
  url: "https://developers.cloudflare.com/1.1.1.1/setup/",
  licence: "no data licence published; Cloudflare website and online services terms",
  note: "Used under Cloudflare's website and online services terms, which publish no separate data licence.",
};

export const miner = createMiner<Env>({
  miner: "osuwon-url",
  version: "1.0.0",
  intent: "URL_SCAN_VERDICT",
  path: "/url-scan",
  maxBodyBytes: 6_000,
  perMinute: 120,
  deadlineMs: 12_000,
  browser: true,
  async health(env) {
    const meta = await loadMeta(env.LISTS);
    return { lists: { ipsum: meta.ipsum ? { entries: meta.ipsum.entries, age_hours: ageHours(meta.ipsum) } : null } };
  },
  async answer(params, env) {
    const target = parseTarget(requireText(params, "url", 4000));
    const checks: Check[] = [];
    const sources: Source[] = [];
    const limits = [
      "The page is never fetched. The verdict comes from the name, the address behind it and the shape of the link, so a clean verdict means nothing known is wrong, not that the page is safe.",
      "Only http and https links, IPv4 addresses and domain names are covered.",
    ];
    const flags: string[] = [];
    const notes: string[] = [];

    // Rules that read only the link itself.
    const eicar = eicarFile(target.path);
    checks.push({ check: "link rules: EICAR antivirus test file", ran: true, flagged: Boolean(eicar), detail: eicar ? `the path names ${eicar}, a harmless file that every antivirus product flags on purpose` : "the path does not name an EICAR test file" });
    if (eicar) flags.push(`the link points at the EICAR antivirus test file (${eicar})`);
    const deceptive = target.userinfo !== "" && deceptiveUserinfo(target.userinfo);
    checks.push({ check: "link rules: web address hidden in the user-name part", ran: true, flagged: deceptive, detail: deceptive ? `"${target.userinfo.slice(0, 60)}" before the @ imitates another site; the real host is ${target.host}` : "no address is hidden before an @" });
    if (deceptive) flags.push(`the part before the @ (${target.userinfo.slice(0, 60)}) imitates another site and the real host is ${target.host}`);
    if (hasPunycode(target.host)) notes.push("The host uses punycode (an internationalised name); it was not judged on that alone.");
    if (target.scheme === "http:") notes.push("The link is plain http, not https.");

    const ipsum = await loadIpTable(env.LISTS, "ipsum");
    const meta = await loadMeta(env.LISTS);
    // Without the list (KV unreachable on a fresh start) the other checks still run: what they flag is answered, what they
    // do not flag is never called safe.
    const unlisted = !ipsum;
    const age = ageHours(meta.ipsum);
    if (age !== null && age > STALE_HOURS) limits.push(`The IPsum copy is ${Math.round(age)} hours old; its refresh has not succeeded since.`);
    if (ipsum) sources.push({ name: FEEDS.ipsum.name, url: FEEDS.ipsum.page, date: meta.ipsum?.fetched_at, licence: FEEDS.ipsum.licence });
    else limits.push("The IPsum list could not be read for this answer; only the other checks ran.");

    if (target.ip !== null) {
      if (isReserved(target.ip)) {
        checks.push({ check: "IPsum host check", ran: true, flagged: false, detail: "the host is a private or reserved address: no public feed lists it, and it cannot be judged from outside" });
        notes.push("The host is a private or reserved address.");
      } else {
        if (!ipsum) throw unavailable("the IPsum list has not been loaded yet; try again shortly");
        const count = ipsum.get(target.ip);
        const hit = count >= LITERAL_MIN;
        checks.push({ check: "IPsum host check", ran: true, flagged: hit, detail: hit ? `the address is on at least ${count >= 3 ? 3 : 2} of IPsum's source blocklists` : "the address is not on IPsum's level-2 list (fewer than 2 source blocklists)" });
        if (hit) flags.push(`the host ${target.host} is on at least ${count >= 3 ? 3 : 2} blocklists aggregated by IPsum`);
      }
      checks.push({ check: "Cloudflare security DNS", ran: false, flagged: null, detail: "not asked: the host is an address, not a name" });
    } else {
      const dns = await checkDomain(target.host, env.FETCHER);
      sources.push(CLOUDFLARE);
      checks.push({ check: "Cloudflare security DNS", ran: true, flagged: dns.blocked, detail: dns.detail });
      if (dns.blocked) flags.push(`Cloudflare's security resolver blocks ${target.host} as malware or phishing`);
      if (dns.missing) notes.push(`${target.host} does not exist in DNS, so there is nothing to visit.`);
      const listed = ipsum ? dns.addresses.map((a) => ({ a, n: ipsum.get(parseIpv4(a) ?? 0) })).filter((x) => x.n >= RESOLVED_MIN) : [];
      if (!ipsum) checks.push({ check: "IPsum host check", ran: false, flagged: null, detail: "the list could not be read" });
      else checks.push({
        check: "IPsum host check",
        ran: true,
        flagged: listed.length > 0,
        detail: dns.addresses.length === 0 ? "the name resolves to no address to check" : listed.length ? `the name resolves to ${listed[0].a}, which is on at least 3 of IPsum's source blocklists` : `none of the ${dns.addresses.length} resolved address(es) is on 3 or more of IPsum's source blocklists`,
      });
      if (listed.length) flags.push(`${target.host} resolves to ${listed[0].a}, which is on at least 3 blocklists aggregated by IPsum`);
    }

    if (unlisted && flags.length === 0) throw unavailable("the IPsum list could not be read, so this link cannot be called safe; try again shortly");
    const safe = flags.length === 0;
    const reason = safe
      ? `No check flagged ${target.host}: ${checks.filter((c) => c.ran).length} checks ran and none found a listing or a deceptive link.${notes.length ? " " + notes.join(" ") : ""}`
      : `Unsafe: ${flags.join("; ")}.`;
    return {
      steadyHash: true,
      inputs: { url: target.href },
      sources,
      method: "Checks the link and its host without loading the page: rules on the link (EICAR test files, an address hidden before an @), Cloudflare's malware-blocking resolver for the name, and the IPsum blocklist aggregate for the address. No language model.",
      result: {
        safe,
        verdict: safe ? "safe" : "unsafe",
        url: target.href,
        host: target.host,
        reason,
        checks,
        notes,
      },
      limits,
    };
  },
});

export default { fetch: miner.fetch };
