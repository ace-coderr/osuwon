export const cveId = (text: string) => /\bCVE-\d{4}-\d{4,19}\b/i.exec(text)?.[0].toUpperCase() ?? null;

/** CVSS 3.0 / 3.1 base score computed from a vector string, as the specification defines it. */
export function cvss3BaseScore(vector: string): number | null {
  const version = /^CVSS:3\.([01])\//.exec(vector)?.[1];
  if (version === undefined) return null;
  const m = Object.fromEntries(vector.split("/").slice(1).map((p) => p.split(":")));
  const changed = m.S === "C";
  const av = ({ N: 0.85, A: 0.62, L: 0.55, P: 0.2 } as Record<string, number>)[m.AV];
  const ac = ({ L: 0.77, H: 0.44 } as Record<string, number>)[m.AC];
  const pr = ({ N: 0.85, L: changed ? 0.68 : 0.62, H: changed ? 0.5 : 0.27 } as Record<string, number>)[m.PR];
  const ui = ({ N: 0.85, R: 0.62 } as Record<string, number>)[m.UI];
  const cia = (v: string) => ({ H: 0.56, L: 0.22, N: 0 } as Record<string, number>)[v];
  const [c, i, a] = [cia(m.C), cia(m.I), cia(m.A)];
  if ([av, ac, pr, ui, c, i, a].some((v) => v === undefined) || (m.S !== "U" && m.S !== "C")) return null;
  const iss = 1 - (1 - c) * (1 - i) * (1 - a);
  const impact = !changed ? 6.42 * iss
    : version === "1" ? 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss * 0.9731 - 0.02, 13)
    : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);
  if (impact <= 0) return 0;
  const exploitability = 8.22 * av * ac * pr * ui;
  const raw = Math.min((changed ? 1.08 : 1) * (impact + exploitability), 10);
  const scaled = Math.round(raw * 100_000);
  return scaled % 10_000 === 0 ? scaled / 100_000 : (Math.floor(scaled / 10_000) + 1) / 10;
}

export type Severity = "NONE" | "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export function severityOf(score: number): Severity {
  return score === 0 ? "NONE" : score < 4 ? "LOW" : score < 7 ? "MEDIUM" : score < 9 ? "HIGH" : "CRITICAL";
}

export interface Rating {
  source: string;
  version: string;
  score: number;
  severity: Severity;
  vector: string | null;
  primary: boolean;
}

/** Every score in an NVD record, NVD's own and those others supplied. */
export function nvdRatings(cve: any): Rating[] {
  const out: Rating[] = [];
  for (const key of ["cvssMetricV31", "cvssMetricV30", "cvssMetricV40", "cvssMetricV2"]) {
    for (const m of cve?.metrics?.[key] ?? []) {
      const score = m?.cvssData?.baseScore;
      if (typeof score !== "number" || score < 0 || score > 10) continue;
      const stated = String(m.cvssData.baseSeverity ?? m.baseSeverity ?? "").toUpperCase();
      out.push({
        source: m.source === "nvd@nist.gov" ? "NVD" : `NVD record, supplied by ${String(m.source).slice(0, 60)}`,
        version: String(m.cvssData.version),
        score,
        severity: ["NONE", "LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(stated) ? (stated as Severity) : severityOf(score),
        vector: m.cvssData.vectorString ?? null,
        primary: m.type === "Primary",
      });
    }
  }
  return out;
}

export function ghsaRating(advisory: any): Rating | null {
  const vector = (advisory?.severity ?? []).find((s: any) => s?.type === "CVSS_V3")?.score;
  if (typeof vector !== "string") return null;
  const score = cvss3BaseScore(vector);
  return score === null ? null : { source: "GitHub Security Advisory", version: vector.slice(5, 8), score, severity: severityOf(score), vector, primary: false };
}

/** The score to report: CVSS 3.1 before 3.0, 4.0 and 2.0, and NVD's own before anyone else's. */
export function pickRating(ratings: Rating[]): Rating | null {
  const rank = (r: Rating) => ["3.1", "3.0", "4.0", "2.0"].indexOf(r.version) * 10 + (r.source === "NVD" ? 0 : r.primary ? 1 : 2);
  return [...ratings].sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** Sources that score the same CVSS generation differently. Different generations are not comparable. */
export function disagreements(ratings: Rating[], chosen: Rating | null): string[] {
  if (!chosen) return [];
  return ratings
    .filter((r) => r !== chosen && r.version[0] === chosen.version[0] && r.score !== chosen.score)
    .map((r) => `${r.source} scores it ${r.score.toFixed(1)} (CVSS ${r.version}), against ${chosen.score.toFixed(1)} from ${chosen.source}.`);
}

/** The one entry for a CVE in the CISA KEV file, without parsing the whole file. */
export function kevEntry(catalogue: string, id: string): any | null {
  const at = catalogue.indexOf(`"${id}"`);
  if (at < 0) return null;
  const start = catalogue.lastIndexOf("{", at);
  let inString = false;
  for (let i = start, depth = 0; start >= 0 && i < catalogue.length; i++) {
    const c = catalogue[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      const entry = JSON.parse(catalogue.slice(start, i + 1));
      return entry.cveID === id ? entry : null;
    }
  }
  return null;
}
