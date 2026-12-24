// Reading a search request, and merging what two scholarly indexes return. Nothing here writes a title or a DOI of its own.

export interface Paper {
  title: string;
  doi: string;
  year: number | null;
  authors: string[];
  venue: string | null;
  type: string | null;
  url: string;
  /** true or false when a source says; null when neither does. */
  retracted: boolean | null;
  retraction_notice_doi: string | null;
  /** How often the index says it is cited; used to tell an original from a reprint of the same title. */
  cited_by: number | null;
  sources: string[];
}

export const findDoi = (text: string): string | null => /\b10\.\d{4,9}\/[^\s"'<>]+/.exec(text)?.[0].replace(/[.,;:?!\]]+$/, "").replace(/\)+$/, (m, at, all) => (all.includes("(") ? m : "")).toLowerCase() ?? null;

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10 };

/** The words to search for, and the first year asked for, if any. */
export function readRequest(query: string, thisYear: number): { text: string; from_year: number | null } {
  let from: number | null = null;
  let text = query;
  const take = (pattern: RegExp, year: (m: RegExpExecArray) => number) => {
    const m = pattern.exec(text);
    if (m) (from = year(m)), (text = text.replace(m[0], " "));
  };
  take(/\b(?:published |from |in |during |over )?(?:the )?(?:last|past) (\d{1,2}|one|two|three|four|five|ten) years?\b/i, (m) => thisYear - (NUMBERS[m[1]!.toLowerCase()] ?? Number(m[1])));
  take(/\b(?:published |from )?since ((?:19|20)\d\d)\b/i, (m) => Number(m[1]));
  take(/\b(?:published )?after ((?:19|20)\d\d)\b/i, (m) => Number(m[1]) + 1);
  take(/\b(?:published )?(?:in|over) (?:the )?(?:last|past) year\b/i, () => thisYear - 1);
  text = text
    .replace(/^\s*(?:please\s+)?(?:find|search for|search|show me|list|get|look up|what are)\s+/i, "")
    .replace(/^\s*(?:(?:recent|some|any)\s+)?(?:(?:peer[- ]reviewed|scholarly|academic|research|scientific)\s+)*(?:papers?|articles?|studies|literature|publications|research)\s+(?:on|about|into|regarding)\s+/i, "")
    .replace(/\bpublished\b\s*$/i, "")
    .replace(/[?.!\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return { text: text || query.trim(), from_year: from };
}

const clean = (s: unknown) => String(s ?? "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
export const plainTitle = (s: string) => clean(s).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const WITHDRAWN = new Set(["retraction", "withdrawal", "removal"]);

export function fromCrossref(item: any): Paper | null {
  const title = clean(item?.title?.[0]);
  const doi = String(item?.DOI ?? "").toLowerCase();
  if (!title || !doi) return null;
  const notice = (item["updated-by"] ?? []).find((u: any) => WITHDRAWN.has(u?.type));
  return {
    title,
    doi,
    year: item.issued?.["date-parts"]?.[0]?.[0] ?? null,
    authors: (item.author ?? []).slice(0, 3).map((a: any) => clean([a.given, a.family].filter(Boolean).join(" ") || a.name)).filter(Boolean),
    venue: clean(item["container-title"]?.[0]) || null,
    type: item.type ?? null,
    url: `https://doi.org/${doi}`,
    retracted: Boolean(notice) || /^retracted\b/i.test(title),
    retraction_notice_doi: notice?.DOI?.toLowerCase() ?? null,
    cited_by: item["is-referenced-by-count"] ?? null,
    sources: ["Crossref"],
  };
}

export function fromOpenAlex(item: any): Paper | null {
  const title = clean(item?.title ?? item?.display_name);
  const doi = String(item?.doi ?? "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").toLowerCase();
  if (!title || !doi) return null;
  return {
    title,
    doi,
    year: item.publication_year ?? null,
    authors: (item.authorships ?? []).slice(0, 3).map((a: any) => clean(a?.author?.display_name)).filter(Boolean),
    venue: clean(item.primary_location?.source?.display_name) || null,
    type: item.type ?? null,
    url: `https://doi.org/${doi}`,
    retracted: typeof item.is_retracted === "boolean" ? item.is_retracted || /^retracted\b/i.test(title) : null,
    retraction_notice_doi: null,
    cited_by: item.cited_by_count ?? null,
    sources: ["OpenAlex"],
  };
}

/** One record a DOI: Crossref's words, and retracted if either says so. */
export function join(a: Paper, b: Paper): Paper {
  const [main, other] = a.sources.includes("Crossref") ? [a, b] : [b, a];
  return {
    ...main,
    year: main.year ?? other.year,
    authors: main.authors.length ? main.authors : other.authors,
    venue: main.venue ?? other.venue,
    retracted: main.retracted || other.retracted ? true : main.retracted ?? other.retracted,
    cited_by: main.cited_by === null && other.cited_by === null ? null : Math.max(main.cited_by ?? 0, other.cited_by ?? 0),
    sources: [...new Set([...main.sources, ...other.sources])],
  };
}

const STOP = new Set("a an and are as at be by for from in into is it of on or the to with what which about between using via how does do recent new study studies paper papers research effect effects".split(" "));
const words = (s: string) => plainTitle(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w));
/** Words compared by their first six letters, so "microplastics" meets "microplastic". */
const stem = (w: string) => w.slice(0, 6);

/** Keeps results whose title shares enough of the words asked, and orders them: an exact title first, then by both indexes' ranks. */
export function rank(text: string, lists: Paper[][], fromYear: number | null): Paper[] {
  const asked = [...new Set(words(text).map(stem))];
  const want = plainTitle(text);
  const needed = Math.max(1, Math.ceil(asked.length * 0.4));
  const scored = new Map<string, { paper: Paper; score: number }>();
  for (const list of lists) {
    list.forEach((paper, i) => {
      const held = scored.get(paper.doi);
      const score = 1 / (10 + i) + (held?.score ?? 0);
      scored.set(paper.doi, { paper: held ? join(held.paper, paper) : paper, score });
    });
  }
  const kept = [...scored.values()]
    .filter(({ paper }) => {
      if (/^(correction|erratum|corrigendum|retraction|reply|comment|withdrawal notice|author correction|publisher correction)\b\s*(:|to|—|-|of|notice)/i.test(paper.title)) return false;
      if (fromYear && !(paper.year !== null && paper.year >= fromYear)) return false;
      const have = new Set(words(`${paper.title} ${paper.authors.join(" ")} ${paper.year ?? ""} ${paper.venue ?? ""}`).map(stem));
      const inTitle = new Set(words(paper.title).map(stem));
      return asked.filter((w) => have.has(w)).length >= needed && asked.some((w) => inTitle.has(w));
    })
    .map((x) => ({ ...x, score: x.score + (plainTitle(x.paper.title).replace(/^retracted (article )?/, "") === want ? 1 : 0) }))
    .sort((first, second) => second.score - first.score)
    .map(({ paper }) => paper);
  // One title is listed once, at its best place: a work often has a preprint, a reprint and an original, and the most cited stands for it.
  const byTitle = new Map<string, Paper>();
  for (const p of kept) {
    const k = plainTitle(p.title).replace(/^retracted (article )?/, "");
    const held = byTitle.get(k);
    if (!held || (p.cited_by ?? 0) > (held.cited_by ?? 0)) byTitle.set(k, p);
  }
  return [...byTitle.values()];
}

const cite = (p: Paper) => `${p.title} (${[p.authors[0] ? `${p.authors[0]}${p.authors.length > 1 ? " et al." : ""}` : null, p.year, p.venue].filter(Boolean).join(", ")}), doi:${p.doi}${p.retracted ? " [RETRACTED]" : ""}`;

const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);

export function write(text: string, papers: Paper[], direct: boolean): { answer: string; brief: string } {
  if (!papers.length) {
    const what = direct ? `No record of the DOI ${text} was found.` : `No paper matching "${cut(text, 120)}" was found.`;
    return { answer: what, brief: cut(direct ? "No record of that DOI was found." : "No matching paper was found.", 80) };
  }
  if (direct) {
    const p = papers[0]!;
    const state = p.retracted ? `It is RETRACTED${p.retraction_notice_doi ? ` (notice doi:${p.retraction_notice_doi})` : ""}.` : p.retracted === false ? "The sources do not mark it retracted." : "Neither source says whether it is retracted.";
    return { answer: `${cite(p)}. ${state}`, brief: cut(`${p.retracted ? "Retracted" : p.retracted === false ? "Not marked retracted" : "Found"}: ${p.title}`, 80) };
  }
  return {
    answer: `${papers.length} paper${papers.length === 1 ? "" : "s"} on "${cut(text, 120)}": ${papers.map((p, i) => `${i + 1}) ${cite(p)}`).join("; ")}.`,
    brief: cut(`${papers.length} papers; first: ${papers[0]!.title}`, 80),
  };
}
