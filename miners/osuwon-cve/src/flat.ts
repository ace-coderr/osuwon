/**
 * The flat answer of /cve/score, made from the same lookup as /cve. The CVSS v3 base score is the only number in it: nothing else that could
 * be read as the score (EPSS, the CVSS version, a v4.0 or v2.0 score) is a number or is quoted.
 */
import { sha256Hex, canonicalJson, type Source } from "../../../packages/core/src/receipt.ts";

export const NOTE_REJECTED = "NVD marks this CVE as rejected.";
export const NOTE_NO_RECORD = "NVD has no record of this CVE identifier.";

interface Full {
  sources: Source[];
  limits: string[];
  result: {
    cve_id: string;
    cvss_score: number | null;
    severity: string | null;
    cvss_version: string | null;
    score_source: string | null;
    description: string | null;
    published: string | null;
    references: string[];
    note: string;
  };
}

/** NVD names another publisher by an identifier. CISA-ADP's is the common one (NVD source API, read 2026-12-25). */
const publisher = (source: string | null) =>
  String(source)
    .replace("NVD record, supplied by 134c704f-9b21-4f2e-91b3-4a467353bcc0", "CISA-ADP, in the NVD record")
    .replace(/^NVD record, supplied by [0-9a-f]{8}-[0-9a-f-]{27}$/, "a publisher named in the NVD record");

/** One sentence: the score and whose it is, or why there is none. */
function sentence(r: Full["result"], v3: boolean, nvdRead: boolean): string {
  if (v3) return `${r.cve_id} has a CVSS v${r.cvss_version} base score of ${r.cvss_score!.toFixed(1)} (${r.severity}), from ${publisher(r.score_source)}.`;
  const none = `${r.cve_id} has no CVSS v3 base score`;
  if (r.note.includes(NOTE_REJECTED)) return `${none} because NVD marks this identifier as rejected.`;
  if (r.note.includes(NOTE_NO_RECORD)) return `${none} because NVD has no record of this identifier.`;
  if (r.cvss_version) return `${none}: it is scored under CVSS v${r.cvss_version}, which is a different scale.`;
  if (!nvdRead) return `${none} in the sources that answered: NVD did not answer just now, so this is not a finding that none exists.`;
  return `${none} because no source has published one yet.`;
}

export async function flatten(full: Full) {
  const r = full.result;
  const v3 = r.cvss_score !== null && Boolean(r.cvss_version?.startsWith("3."));
  const sources = full.sources.filter((s) => !/^(FIRST EPSS|CISA )/.test(s.name));
  const limits = [
    "Only a CVSS v3.0 or v3.1 base score is given; it takes no account of your environment.",
    ...full.limits.filter((l) => /^NVD was unavailable|This answer was assembled at/.test(l)),
    ...(/ scores it /.test(r.note) ? ["Another publisher scores this CVE differently; the score of the source named is given."] : []),
  ];
  const flat = {
    cve_id: r.cve_id,
    cvss_score: v3 ? r.cvss_score : null,
    severity: v3 ? r.severity : null,
    cvss_version: v3 ? `CVSS v${r.cvss_version} from ${publisher(r.score_source)}` : null,
    description: r.description,
    published: r.published,
    references: r.references,
    answer: sentence(r, v3, sources.some((s) => s.name.startsWith("NVD CVE API"))),
    sources,
    limits,
  };
  return { ...flat, sha256: await sha256Hex(canonicalJson(flat)) };
}
