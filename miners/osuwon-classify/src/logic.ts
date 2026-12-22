import { normalise } from "../../../packages/core/src/text.ts";

/** The caller's labels, exactly as written: split on commas and the like, de-duplicated. */
export function parseCategories(raw: string): string[] {
  const text = raw.trim().replace(/^\[([\s\S]*)\]$/, "$1");
  const hard = text.split(/[,;|\n]+/);
  let parts = hard.length > 1 ? hard : text.split(/\s+\bor\b\s+/i);
  // "positive/negative", "spam vs ham": read as a list only when nothing else separates the labels.
  if (parts.length < 2) parts = text.split(/\s*\/\s*|\s+(?:vs\.?|versus)\s+/i);
  const out = new Map<string, string>();
  for (const part of parts) {
    const label = part.replace(/^\s*(?:or|and)\s+/i, "").replace(/^[\s"'“”‘’\-*]+|[\s"'“”‘’.]+$/g, "");
    // A long label is a description of a category: it is cut, never dropped.
    const kept = label.slice(0, 200).trim();
    if (kept && !out.has(kept.toLowerCase())) out.set(kept.toLowerCase(), kept);
  }
  return [...out.values()].slice(0, 30);
}

/** A list of one label is still a question, "is it this or not": the label is weighed against a second one. */
export function withAlternative(categories: string[]): string[] {
  if (categories.length !== 1) return categories;
  return [...categories, categories[0].toLowerCase() === "other" ? "something else" : "other"];
}

/** Everyday words that point at common label names. Used only as a second, independent signal. */
const HINTS: Record<string, string> = {
  billing: "charge charged invoice payment refund price subscription card receipt fee paid",
  technical: "error crash bug broken loading slow install update failed fails freeze server",
  account: "login log password username sign email locked access profile reset",
  spam: "winner prize free click offer urgent lottery crypto guaranteed",
  positive: "love great excellent amazing happy fantastic thanks",
  negative: "hate terrible awful bad worst angry disappointed",
  sports: "match game team player league score goal tournament season",
  politics: "election government minister parliament policy vote senate president",
  technology: "software device chip app computer phone ai internet",
  business: "company market revenue profit shares merger investor sales",
  finance: "bank loan interest stock market inflation investment currency",
  health: "doctor patient disease vaccine hospital symptom medicine treatment",
  shipping: "delivery package tracking courier arrived shipment parcel",
};

const stem = (w: string) => w.slice(0, 5);

/** How many words of the text support a label: its own words, plus the hint words for known labels. */
export function lexicalScores(text: string, categories: string[]): number[] {
  const words = new Set((normalise(text).match(/\p{L}{3,}/gu) ?? []).map(stem));
  return categories.map((c) => {
    const names = normalise(c).match(/\p{L}{2,}/gu) ?? [];
    const related = new Set([...names, ...names.flatMap((n) => (Object.hasOwn(HINTS, n) ? HINTS[n] : "").split(" "))].filter((w) => w.length >= 3).map(stem));
    return [...related].filter((w) => words.has(w)).length;
  });
}

export interface Vote {
  index: number;
  reason: string;
  p: number;
}

/** Read one model reply against the order it was shown. A label that is not in the list is no vote. */
export function readVote(reply: Record<string, unknown>, shown: string[], categories: string[]): Vote | null {
  const label = typeof reply.category === "string" ? reply.category.trim().toLowerCase() : "";
  const byLabel = categories.findIndex((c) => c.toLowerCase() === label);
  const n = Number(reply.number);
  const byNumber = Number.isInteger(n) && n >= 1 && n <= shown.length ? categories.indexOf(shown[n - 1]) : -1;
  const index = byLabel >= 0 ? byLabel : byNumber;
  if (index < 0) return null;
  const p = Number(reply.confidence);
  return { index, reason: typeof reply.reason === "string" ? reply.reason.trim().slice(0, 300) : "", p: p >= 0 && p <= 1 ? p : 0.5 };
}

/**
 * Confidence is set by how independent readings agree, not by what the model claims about itself.
 * The levels are checked against a hand-labelled set (see SPEC.md).
 */
export const CONFIDENCE = { agreeAndWords: 0.95, agree: 0.85, majorityAndWords: 0.7, majority: 0.6, split: 0.35, unanswered: 0.5 };

export function decide(votes: Vote[], lexical: number[]): { index: number; confidence: number; reason: string } {
  const tally = new Map<number, number>();
  for (const v of votes) tally.set(v.index, (tally.get(v.index) ?? 0) + 1);
  const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1] || lexical[b[0]] - lexical[a[0]] || a[0] - b[0]);
  const [index, count] = ranked[0];
  const best = Math.max(...lexical);
  const words = best > 0 && lexical[index] === best && lexical.filter((s) => s === best).length === 1;
  const confidence =
    votes.length === 1 ? CONFIDENCE.unanswered
    : count === votes.length ? (words ? CONFIDENCE.agreeAndWords : CONFIDENCE.agree)
    : count >= 2 ? (words ? CONFIDENCE.majorityAndWords : CONFIDENCE.majority)
    : CONFIDENCE.split;
  return { index, confidence, reason: votes.find((v) => v.index === index)!.reason };
}
