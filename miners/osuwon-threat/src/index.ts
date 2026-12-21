import { MinerError, unavailable, upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { checkDomain } from "../../../packages/feeds/src/doh.ts";
import { isReserved } from "../../../packages/feeds/src/ipv4.ts";
import type { KvStore } from "../../../packages/feeds/src/kv.ts";
import { ageHours, FEEDS, loadIpTable, loadKev, readMeta, refreshFeed, type FeedId, type Meta } from "../../../packages/feeds/src/lists.ts";
import { parseIndicator, type Indicator } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
  /** The indexed lists, refreshed on a schedule. */
  LISTS?: KvStore;
}

interface Evidence {
  source: string;
  checked: boolean;
  listed: boolean | null;
  detail: string;
}

const CLOUDFLARE_NOTE = "Cloudflare's security resolver (malware and phishing blocking) is used under Cloudflare's website and online services terms, which publish no separate data licence.";
const STALE_HOURS = 72;

const CIRCL: Source = {
  name: "CIRCL hashlookup",
  url: "https://www.circl.lu/services/hashlookup/",
  licence: "CC-BY (commercial use allowed; acknowledgement is a reference to the CIRCL hashlookup page)",
};
const CLOUDFLARE: Source = {
  name: "Cloudflare 1.1.1.2 security DNS over HTTPS",
  url: "https://developers.cloudflare.com/1.1.1.1/setup/",
  licence: "no data licence published; Cloudflare website and online services terms",
  note: CLOUDFLARE_NOTE,
};

const feedSource = (id: FeedId, meta: Meta): Source => ({ name: FEEDS[id].name, url: FEEDS[id].page, date: meta[id]?.fetched_at, licence: FEEDS[id].licence });

export const miner = createMiner<Env>({
  miner: "osuwon-threat",
  version: "1.0.0",
  intent: "THREAT_INTELLIGENCE_INDICATOR",
  path: "/threat",
  maxBodyBytes: 4_000,
  perMinute: 120,
  deadlineMs: 12_000,
  async health(env) {
    const meta = await readMeta(env.LISTS);
    return {
      lists: Object.fromEntries((Object.keys(FEEDS) as FeedId[]).map((id) => [id, meta[id] ? { entries: meta[id]!.entries, age_hours: ageHours(meta[id]) } : null])),
    };
  },
  async answer(params, env) {
    const indicator = parseIndicator(requireText(params, "indicator", 2000));
    const meta = await readMeta(env.LISTS);
    const evidence: Evidence[] = [];
    const sources: Source[] = [];
    const limits = ["Absence from these feeds is not proof that an indicator is safe.", "Covered: IPv4 addresses, domains and URLs (by host), file hashes, CVE identifiers. Not covered: IPv6 and named actors."];
    const stale = (id: FeedId) => {
      const age = ageHours(meta[id]);
      if (age !== null && age > STALE_HOURS) limits.push(`The ${FEEDS[id].name} copy is ${Math.round(age)} hours old; its refresh has not succeeded since.`);
    };

    let malicious = false;
    let reason: string;

    switch (indicator.kind) {
      case "ipv4": {
        if (isReserved(indicator.ip!)) {
          evidence.push({ source: "address range", checked: true, listed: false, detail: "private, loopback, shared, multicast or reserved range: it cannot appear on a public feed" });
          reason = `${indicator.value} is in a private or reserved range, so no public threat feed lists it.`;
          break;
        }
        const [ipsum, tor] = await Promise.all([loadIpTable(env.LISTS, "ipsum"), loadIpTable(env.LISTS, "tor")]);
        if (!ipsum) throw unavailable("the IPsum list has not been loaded yet; try again shortly");
        const count = ipsum.get(indicator.ip!);
        malicious = count >= 2;
        evidence.push({
          source: FEEDS.ipsum.name,
          checked: true,
          listed: malicious,
          detail: malicious ? `on at least ${count >= 3 ? 3 : 2} of IPsum's source blocklists` : "not on IPsum's level-2 list (fewer than 2 source blocklists)",
        });
        sources.push(feedSource("ipsum", meta));
        stale("ipsum");
        let isTor: boolean | null = null;
        if (tor) {
          isTor = tor.get(indicator.ip!) > 0;
          evidence.push({ source: FEEDS.tor.name, checked: true, listed: isTor, detail: isTor ? "a current Tor exit relay (context only: using Tor is not itself a threat report)" : "not a current Tor exit relay" });
          sources.push(feedSource("tor", meta));
          stale("tor");
        } else {
          evidence.push({ source: FEEDS.tor.name, checked: false, listed: null, detail: "the Tor exit list is not loaded" });
        }
        reason = malicious
          ? `${indicator.value} is reported by at least ${count >= 3 ? 3 : 2} independent blocklists aggregated by IPsum${isTor ? " and is a current Tor exit relay" : ""}.`
          : `${indicator.value} is on fewer than 2 of IPsum's blocklists${isTor ? " (it is a Tor exit relay, which alone is not counted as malicious)" : ""}.`;
        break;
      }
      case "domain": {
        const dns = await checkDomain(indicator.value, env.FETCHER);
        malicious = dns.blocked;
        evidence.push({ source: CLOUDFLARE.name, checked: true, listed: dns.blocked, detail: dns.detail });
        sources.push(CLOUDFLARE);
        reason = dns.blocked
          ? `${indicator.value} is classed as malware or phishing by Cloudflare's security resolver, which refuses to resolve it.`
          : dns.missing
            ? `${indicator.value} does not exist in DNS, so nothing is reported about it.`
            : `${indicator.value} is not blocked by Cloudflare's security resolver.`;
        limits.push("A domain is judged by one source: Cloudflare's malware and phishing blocking.");
        break;
      }
      case "hash": {
        const res = await circl(indicator, env.FETCHER);
        malicious = res.known !== null;
        evidence.push({ source: CIRCL.name, checked: true, listed: malicious, detail: res.detail });
        sources.push(CIRCL);
        reason = malicious
          ? `CIRCL hashlookup flags this ${indicator.hash} digest as known malicious (${res.known}).${res.test ? " It is the harmless EICAR antivirus test file." : ""}`
          : res.found
            ? `CIRCL hashlookup knows this digest as an ordinary file and carries no malicious flag for it.`
            : `CIRCL hashlookup has no record of this digest.`;
        limits.push("A hash is judged by one source: CIRCL hashlookup's malicious flag. It is not a multi-engine antivirus scan.");
        break;
      }
      case "cve": {
        const kev = await loadKev(env.LISTS);
        if (!kev) throw unavailable("the CISA KEV list has not been loaded yet; try again shortly");
        const entry = kev.get(indicator.value);
        malicious = Boolean(entry);
        evidence.push({
          source: FEEDS.kev.name,
          checked: true,
          listed: malicious,
          detail: entry ? `added ${entry.added} (${entry.vendor} ${entry.product})` : "not in the catalog",
        });
        sources.push(feedSource("kev", meta));
        stale("kev");
        reason = entry
          ? `${indicator.value} is in CISA's Known Exploited Vulnerabilities catalog (added ${entry.added}), so it is reported as exploited in the wild.`
          : `${indicator.value} is not in CISA's Known Exploited Vulnerabilities catalog.`;
        limits.push("A CVE is judged by one source: CISA KEV. A CVE that is not listed may still be exploited.");
        break;
      }
    }

    return {
      inputs: { indicator: indicator.value },
      sources,
      method: "Looks the indicator up in public feeds that fit its type: IPsum and the Tor exit list for addresses, Cloudflare's malware-blocking resolver for domains, CIRCL hashlookup for file hashes, CISA KEV for CVEs. No language model; each verdict is a lookup.",
      result: {
        malicious,
        verdict: malicious ? "malicious" : "not_listed",
        indicator: indicator.value,
        indicator_type: indicator.kind,
        reason: indicator.note ? `${reason} ${indicator.note}` : reason,
        evidence,
      },
      limits,
    };
  },
});

async function circl(indicator: Indicator, fetcher?: Fetcher): Promise<{ found: boolean; known: string | null; detail: string; test: boolean }> {
  let res;
  try {
    res = await safeFetch(`https://hashlookup.circl.lu/lookup/${indicator.hash}/${indicator.value}`, { allow: ["hashlookup.circl.lu"], timeoutMs: 5000, maxBytes: 200_000, cacheTtl: 600, fetcher, headers: { accept: "application/json", "user-agent": "osuwon-threat/1.0" } });
  } catch (error) {
    throw unavailable(`CIRCL hashlookup did not answer: ${(error as Error).message}`);
  }
  if (res.status === 404) return { found: false, known: null, detail: "no record of this digest", test: false };
  if (res.status !== 200) throw unavailable(`CIRCL hashlookup answered ${res.status}`);
  let record: any;
  try {
    record = JSON.parse(res.text);
  } catch {
    throw upstreamError("CIRCL hashlookup sent a reply that is not JSON");
  }
  const flag = record?.KnownMalicious;
  const known = typeof flag === "string" && flag ? flag.slice(0, 80) : Array.isArray(flag) && flag.length ? flag.join(", ").slice(0, 80) : null;
  const name = typeof record?.FileName === "string" ? record.FileName.slice(0, 80) : "";
  return {
    found: true,
    known,
    test: /^eicar/i.test(name.split("/").pop() ?? ""),
    detail: `${known ? `flagged malicious by ${known}` : "known file with no malicious flag"}${name ? `; file name ${name}` : ""}`,
  };
}

/** The schedule runs every hour and refreshes the feed whose turn it is, so no single run has much to do. */
export const SCHEDULE: Record<number, FeedId> = { 0: "tor", 1: "kev", 3: "ipsum", 6: "tor", 7: "kev", 12: "tor", 13: "kev", 15: "ipsum", 18: "tor", 19: "kev" };

export default {
  fetch: miner.fetch,
  async scheduled(event: { scheduledTime: number }, env: Env) {
    const feed = SCHEDULE[new Date(event.scheduledTime).getUTCHours()];
    if (!feed || !env.LISTS) return;
    const result = await refreshFeed(env.LISTS, feed, env.FETCHER);
    console.log(`refresh ${feed}: ${result.ok ? `ok, ${result.entries} entries, ${result.bytes} bytes` : `failed: ${result.error}`}`);
  },
};
