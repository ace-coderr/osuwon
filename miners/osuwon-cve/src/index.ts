import { invalidInput, MinerError, unavailable, upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher, type SafeResponse } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type RateLimiter } from "../../../packages/core/src/worker.ts";
import { cveId, disagreements, ghsaRating, kevEntry, nvdRatings, pickRating } from "./logic.ts";

export interface Env {
  RATE_LIMITER?: RateLimiter;
  FETCHER?: Fetcher;
  /** Optional free NVD key, set with `wrangler secret put`. It raises NVD's rate limit. */
  NVD_API_KEY?: string;
}

const HOSTS = ["services.nvd.nist.gov", "raw.githubusercontent.com", "api.first.org", "api.osv.dev"] as const;
const KEV_URL = "https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json";
const NVD_NOTICE = "This product uses the NVD API but is not endorsed or certified by the NVD.";

export const miner = createMiner<Env>({
  miner: "osuwon-cve",
  version: "1.0.0",
  intent: "CVE_LOOKUP_CVSS",
  path: "/cve",
  maxBodyBytes: 4_000,
  perMinute: 60,
  health: (env) => ({ upstreams: HOSTS, nvd_key: Boolean(env.NVD_API_KEY) }),
  async answer(params, env) {
    const asked = requireText(params, "cve_id", 500);
    const id = cveId(asked);
    if (!id) throw invalidInput("cve_id must be a CVE identifier such as CVE-2024-3094");

    const get = async (url: string, maxBytes: number, cacheTtl: number, headers: Record<string, string> = {}): Promise<SafeResponse> => {
      const res = await safeFetch(url, { allow: HOSTS, timeoutMs: 9000, maxBytes, cacheTtl, fetcher: env.FETCHER, headers: { "user-agent": "osuwon-cve/1.0", ...headers } });
      if (res.status !== 200 && res.status !== 404) throw upstreamError(`${new URL(url).hostname} answered ${res.status}`);
      return res;
    };
    const osv = async (key: string) => {
      const res = await get(`https://api.osv.dev/v1/vulns/${encodeURIComponent(key)}`, 600_000, 3600);
      return res.status === 200 ? JSON.parse(res.text) : null;
    };

    const [nvdRes, epssRes, ghsaRes] = await Promise.allSettled([
      get(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${id}`, 2_000_000, 3600, env.NVD_API_KEY ? { apiKey: env.NVD_API_KEY } : {}).then((r) => {
        if (r.status !== 200) throw upstreamError(`NVD answered ${r.status}`);
        return JSON.parse(r.text);
      }),
      get(`https://api.first.org/data/v1/epss?cve=${id}`, 20_000, 3600).then((r) => JSON.parse(r.text).data?.[0] ?? null),
      osv(id).then(async (record) => {
        const ghsa = (record?.aliases ?? []).find((a: string) => /^GHSA-[\w-]+$/.test(a));
        return ghsa ? await osv(ghsa) : null;
      }),
    ]);

    const nvd = nvdRes.status === "fulfilled" ? nvdRes.value : null;
    const cve = nvd?.vulnerabilities?.[0]?.cve ?? null;
    const advisory = ghsaRes.status === "fulfilled" ? ghsaRes.value : null;
    if (!nvd && !advisory) {
      const reason = nvdRes.status === "rejected" && nvdRes.reason instanceof MinerError ? nvdRes.reason.message : "NVD gave no usable answer";
      throw unavailable(`no score source is available for ${id}: ${reason}; GitHub Advisory has no record to fall back on`);
    }

    const ratings = [...(cve ? nvdRatings(cve) : [])];
    const fromGhsa = advisory && ghsaRating(advisory);
    if (fromGhsa) ratings.push(fromGhsa);
    const chosen = pickRating(ratings);

    const sources: Source[] = [];
    const notes: string[] = [];
    const limits = ["Scores are base scores only; they take no account of your environment."];
    if (nvd) sources.push({ name: "NVD CVE API 2.0", url: `https://nvd.nist.gov/vuln/detail/${id}`, date: nvd.timestamp, licence: "US government work; NVD API terms", note: NVD_NOTICE });
    else limits.push("NVD was unavailable, so this answer comes from the GitHub Security Advisory only.");

    // NVD copies CISA's KEV fields into each record. CISA's own 2 MB file is read only when NVD cannot answer,
    // because searching it costs far more processing time than the rest of the request.
    let kev: Record<string, unknown> = { listed: null };
    if (cve) {
      kev = cve.cisaExploitAdd
        ? { listed: true, date_added: cve.cisaExploitAdd, due_date: cve.cisaActionDue, required_action: cve.cisaRequiredAction }
        : { listed: false };
      sources.push({ name: "CISA Known Exploited Vulnerabilities, as carried in the NVD record", url: "https://www.cisa.gov/known-exploited-vulnerabilities-catalog", licence: "CC0-1.0" });
      limits.push("Exploitation status is as NVD records it from CISA; a very recent listing may not be there yet.");
    } else if (!nvd) {
      try {
        const file = await get(KEV_URL, 4_000_000, 3600);
        if (file.status !== 200) throw upstreamError("the KEV file is missing");
        const found = kevEntry(file.text, id);
        kev = found ? { listed: true, date_added: found.dateAdded, due_date: found.dueDate, required_action: found.requiredAction } : { listed: false };
        const version = /"catalogVersion"\s*:\s*"([^"]+)"/.exec(file.text.slice(0, 600))?.[1];
        sources.push({ name: "CISA Known Exploited Vulnerabilities", url: KEV_URL, version, licence: "CC0-1.0" });
      } catch {
        limits.push("The CISA KEV list could not be checked.");
      }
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
    if (cve?.vulnStatus === "Rejected") notes.push("NVD marks this CVE as rejected.");
    if (chosen && chosen.version !== "3.1") notes.push(`No CVSS 3.1 score is published; this is CVSS ${chosen.version}.`);
    if (kev.listed === true) notes.push(`Listed by CISA as exploited in the wild since ${kev.date_added}.`);
    if (epss) notes.push(`EPSS estimates a ${(Number(epss.probability_30_days) * 100).toFixed(1)}% chance of exploitation activity in the next 30 days.`);

    const english = cve?.descriptions?.find((d: any) => d.lang === "en")?.value ?? advisory?.summary ?? null;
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
    if (cve === null && nvd) notes.push("NVD has no record of this CVE identifier.");
    else if (!chosen) notes.push("No source has published a CVSS score for this CVE yet.");

    return {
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
        published: cve?.published?.slice(0, 10) ?? advisory?.published?.slice(0, 10) ?? null,
        references,
        kev,
        epss,
        note: notes.join(" "),
      },
      limits,
    };
  },
});

export default miner;
