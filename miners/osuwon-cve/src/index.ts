import { invalidInput, MinerError, unavailable, upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher, type SafeResponse } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type RateLimiter } from "../../../packages/core/src/worker.ts";
import { KEV, KEV_VERSION } from "./kev-snapshot.ts";
import { cveId, disagreements, ghsaRating, kevDates, nvdRatings, osvRating, pickRating } from "./logic.ts";
import { FRESH_MS, fromCache, readAnswer, SHORT_MS, writeAnswer } from "./cache.ts";
import { ghsaAlias, slimNvd, type KvStore } from "./nvd.ts";
import { answeredScore, askedCve, recordCveCall } from "./calllog.ts";
import { flatten, NOTE_NO_RECORD, NOTE_REJECTED } from "./flat.ts";
import type { Db } from "../../../packages/core/src/budget.ts";

export interface Env {
  RATE_LIMITER?: RateLimiter;
  FETCHER?: Fetcher;
  /** Finished answers are kept here so throttling does not become failures. */
  CACHE?: KvStore;
  /** Optional free NVD key, set with `wrangler secret put`. It raises NVD's rate limit. */
  NVD_API_KEY?: string;
  /** The call log: time, address, path, CVE id, our score and status. Without it nothing is written. */
  CVE_LOG?: Db;
}

const HOSTS = ["services.nvd.nist.gov", "api.first.org", "api.osv.dev"] as const;
const KEV_PAGE = "https://www.cisa.gov/known-exploited-vulnerabilities-catalog";
const NVD_NOTICE = "This product uses the NVD API but is not endorsed or certified by the NVD.";

/** An upstream reply that is not JSON counts as no reply. */
const parsed = (text: string): any => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const miner = createMiner<Env>({
  miner: "osuwon-cve",
  version: "1.0.0",
  intent: "CVE_LOOKUP_CVSS",
  path: "/cve",
  maxBodyBytes: 4_000,
  perMinute: 60,
  deadlineMs: 15_000,
  browser: true,
  health: (env) => ({ upstreams: HOSTS, nvd_key: Boolean(env.NVD_API_KEY), nvd_cache: Boolean(env.CACHE), kev_snapshot: KEV_VERSION }),
  async answer(params, env) {
    const asked = requireText(params, "cve_id", 500);
    const id = cveId(asked);
    if (!id) throw invalidInput("cve_id must be a CVE identifier such as CVE-2024-3094");

    const hit = await readAnswer(env.CACHE, id);
    if (hit && Date.now() - hit.at < hit.freshMs) return fromCache(hit, "Served from cache.");

    const fetchRaw = (url: string, maxBytes: number, cacheTtl: number, headers: Record<string, string> = {}, truncate = false): Promise<SafeResponse> =>
      safeFetch(url, { allow: HOSTS, timeoutMs: 5000, maxBytes, truncate, cacheTtl, fetcher: env.FETCHER, headers: { "user-agent": "osuwon-cve/1.0", ...headers } });
    const get = async (url: string, maxBytes: number, cacheTtl: number, headers: Record<string, string> = {}, truncate = false): Promise<SafeResponse> => {
      const res = await fetchRaw(url, maxBytes, cacheTtl, headers, truncate);
      if (res.status !== 200 && res.status !== 404) throw upstreamError(`${new URL(url).hostname} answered ${res.status}`);
      return res;
    };
    // A key that NVD refuses (400, 401 or 403) must never break a lookup: the same request is repeated at once without it.
    const nvdGet = async (url: string): Promise<SafeResponse> => {
      if (env.NVD_API_KEY) {
        const keyed = await fetchRaw(url, 3_000_000, 3600, { apiKey: env.NVD_API_KEY }).catch(() => null);
        if (keyed && (keyed.status === 200 || keyed.status === 404)) {
          console.log(`nvd answered ${keyed.status} to the request with the key`);
          return keyed;
        }
        if (keyed && ![400, 401, 403].includes(keyed.status)) throw upstreamError(`services.nvd.nist.gov answered ${keyed.status}`);
        if (keyed) console.warn(`nvd refused the key with ${keyed.status}; retrying without it`);
      }
      return get(url, 3_000_000, 3600);
    };
    const osv = async (key: string, maxBytes: number, truncate = false) => {
      const res = await get(`https://api.osv.dev/v1/vulns/${encodeURIComponent(key)}`, maxBytes, 3600, {}, truncate);
      return res.status === 200 ? res.text : null;
    };

    const [nvdRes, epssRes, osvRes] = await Promise.allSettled([
      nvdGet(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${id}`).then((r) => {
        if (r.status !== 200) throw upstreamError(`NVD answered ${r.status}`);
        return slimNvd(r.text);
      }),
      get(`https://api.first.org/data/v1/epss?cve=${id}`, 20_000, 3600).then((r) => JSON.parse(r.text).data?.[0] ?? null),
      // Only the advisory id is needed from the CVE record, and it comes near the top, so the rest is not read.
      osv(id, 24_000, true).then(async (head) => {
        const ghsa = head && ghsaAlias(head);
        const found = ghsa ? await osv(ghsa, 200_000).catch(() => null) : null;
        return found ? parsed(found) : null;
      }),
    ]);
    // NVD refused or is down: an answer assembled earlier is better than one without NVD.
    if (nvdRes.status === "rejected" && hit) return fromCache(hit, "NVD did not answer just now.");

    const nvd = nvdRes.status === "fulfilled" ? nvdRes.value : null;
    const cve = nvd?.cve ?? null;
    const advisory = osvRes.status === "fulfilled" ? osvRes.value : null;
    // OSV's own CVE record (converted from the NVD and CVE List data) is used only when NVD cannot answer.
    const whole = nvd ? null : await osv(id, 600_000).catch(() => null);
    const converted = whole ? parsed(whole) : null;
    const fromGhsa = advisory && ghsaRating(advisory);
    const fromOsv = converted && osvRating(converted);
    if (!nvd && !fromGhsa && !fromOsv) {
      const reason = nvdRes.status === "rejected" && nvdRes.reason instanceof MinerError ? nvdRes.reason.message : "NVD gave no usable answer";
      throw unavailable(`no score source is available for ${id}: ${reason}; OSV has no score to fall back on`);
    }

    const ratings = [...(cve ? nvdRatings(cve) : [])];
    if (fromGhsa) ratings.push(fromGhsa);
    if (fromOsv) ratings.push(fromOsv);
    const chosen = pickRating(ratings);

    const sources: Source[] = [];
    const notes: string[] = [];
    const limits = ["Scores are base scores only; they take no account of your environment."];
    if (nvd) sources.push({ name: "NVD CVE API 2.0", url: `https://nvd.nist.gov/vuln/detail/${id}`, date: nvd.timestamp, licence: "US government work; NVD API terms", note: NVD_NOTICE });
    else limits.push("NVD was unavailable, so this answer comes from OSV.");
    if (converted) sources.push({ name: "OSV CVE record, converted from NVD and CVE List data", url: `https://osv.dev/vulnerability/${id}`, date: converted.modified, licence: "CC-BY-4.0" });

    // NVD copies CISA's KEV fields into each record. Without NVD, a snapshot of CISA's list built into the
    // Worker is used.
    let kev: Record<string, unknown> = { listed: null };
    if (cve) {
      kev = cve.cisaExploitAdd
        ? { listed: true, date_added: cve.cisaExploitAdd, due_date: cve.cisaActionDue, required_action: cve.cisaRequiredAction }
        : { listed: false };
      sources.push({ name: "CISA Known Exploited Vulnerabilities, as carried in the NVD record", url: KEV_PAGE, licence: "CC0-1.0" });
      limits.push("Exploitation status is as NVD records it from CISA; a very recent listing may not be there yet.");
    } else if (!nvd) {
      const entry = kevDates(KEV, id);
      kev = entry ? { listed: true, date_added: entry[0], due_date: entry[1] } : { listed: false, checked_against: KEV_VERSION };
      sources.push({ name: "CISA Known Exploited Vulnerabilities, snapshot", url: KEV_PAGE, version: KEV_VERSION, licence: "CC0-1.0" });
    }

    const e = epssRes.status === "fulfilled" ? epssRes.value : null;
    let epss: Record<string, unknown> | null = null;
    if (e) {
      epss = { probability_30_days: Number(e.epss), percentile: Number(e.percentile), date: e.date };
      sources.push({ name: "FIRST EPSS", url: "https://www.first.org/epss/", date: e.date, licence: "free to use with attribution" });
    } else {
      limits.push("No EPSS score was available.");
    }
    if (advisory) sources.push({ name: `GitHub Security Advisory ${advisory.id} (via OSV)`, url: `https://github.com/advisories/${advisory.id}`, date: advisory.modified, licence: "CC-BY-4.0" });

    notes.push(...disagreements(ratings, chosen));
    if (cve?.vulnStatus === "Rejected") notes.push(NOTE_REJECTED);
    if (chosen && chosen.version !== "3.1") notes.push(`No CVSS 3.1 score is published; this is CVSS ${chosen.version}.`);
    if (kev.listed === true) notes.push(`Listed by CISA as exploited in the wild since ${kev.date_added}.`);
    if (epss) notes.push(`EPSS estimates a ${(Number(epss.probability_30_days) * 100).toFixed(1)}% chance of exploitation activity in the next 30 days.`);

    const english = cve?.descriptions?.[0]?.value ?? advisory?.summary ?? converted?.details ?? null;
    const references = [
      ...new Set([
        ...(cve ? [`https://nvd.nist.gov/vuln/detail/${id}`] : []),
        ...(advisory ? [`https://github.com/advisories/${advisory.id}`] : []),
        ...[...(cve?.references ?? [])]
          .sort((a: any, b: any) => Number(Boolean(b.tags?.includes("Vendor Advisory"))) - Number(Boolean(a.tags?.includes("Vendor Advisory"))))
          .map((r: any) => r.url),
      ]),
    ].slice(0, 8);

    const unknown = nvd && !cve && !advisory;
    if (cve === null && nvd) notes.push(NOTE_NO_RECORD);
    else if (!chosen) notes.push("No source has published a CVSS score for this CVE yet.");

    const answer = {
      inputs: { cve_id: id },
      sources,
      method: "Published CVSS scores from the NVD record and the GitHub advisory; CISA KEV and FIRST EPSS looked up by identifier.",
      result: {
        cve_id: id,
        cvss_score: chosen?.score ?? null,
        severity: chosen?.severity ?? null,
        cvss_version: chosen?.version ?? null,
        cvss_vector: chosen?.vector ?? null,
        score_source: chosen?.source ?? null,
        description: unknown ? `No record found for ${id}.` : english ? String(english).replace(/\s+/g, " ").slice(0, 700) : null,
        published: cve?.published?.slice(0, 10) ?? advisory?.published?.slice(0, 10) ?? converted?.published?.slice(0, 10) ?? null,
        references,
        kev,
        epss,
        note: notes.join(" "),
      },
      limits,
    };
    // Only real records are kept, so made-up identifiers cannot use up the daily write allowance.
    if (cve) await writeAnswer(env.CACHE, id, answer, chosen && epss && osvRes.status === "fulfilled" ? FRESH_MS : SHORT_MS);
    return answer;
  },
});

/** /cve/score is the same lookup as /cve, with the same limits and errors, laid out flat. */
async function served(request: Request, env: Env, ctx?: { waitUntil(work: Promise<unknown>): void }): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== "/cve/score") return miner.fetch(request, env, ctx);
  url.pathname = "/cve";
  const response = await miner.fetch(new Request(url, request), env, ctx);
  if (response.status !== 200) return response;
  return new Response(JSON.stringify(await flatten((await response.json()) as Parameters<typeof flatten>[0])), { status: 200, headers: response.headers });
}

/** The miner, with each request written to the call log (time, address, path, CVE id, our score, status) and nothing else. */
export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil(work: Promise<unknown>): void }): Promise<Response> {
    if (!env.CVE_LOG) return served(request, env, ctx);
    const { pathname } = new URL(request.url);
    const lookup = pathname === "/cve" || pathname === "/cve/score";
    const path = lookup || pathname === "/health" ? pathname : "other";
    // The body can be read once, so the miner gets the request and the log reads a copy.
    const copy = lookup ? request.clone() : null;
    const response = await served(request, env, ctx);
    const db = env.CVE_LOG;
    const write = (async () => {
      const cve_id = copy ? await askedCve(copy) : null;
      const score = lookup && response.status === 200 ? await answeredScore(response.clone()) : null;
      await recordCveCall(db, { ip: request.headers.get("cf-connecting-ip") ?? "unknown", path, cve_id, score, status: response.status });
    })().catch(() => {});
    if (ctx) ctx.waitUntil(write);
    else await write;
    return response;
  },
};
