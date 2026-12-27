// Reading a search request, and merging what Crossref, arXiv and DataCite return. No title or DOI is made up here: the one
// DOI built from a record is arXiv's own form for an arXiv id, and it is listed only after DataCite confirms it.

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
  /** Family name of the first author, to tell a copy of a work from another work of the same title. */
  surname: string;
  /** Set on a later record of a work already listed. */
  label: "published version" | "possible re-registration" | "another record with this title" | null;
}

export const findDoi = (text: string): string | null => /\b10\.\d{4,9}\/[^\s"'<>]+/.exec(text)?.[0].replace(/[.,;:?!\]]+$/, "").replace(/\)+$/, (m, at, all) => (all.includes("(") ? m : "")).toLowerCase() ?? null;

const ARXIV_DOI = "10.48550/arxiv.";
export const arxivDoi = (id: string) => `${ARXIV_DOI}${id.toLowerCase()}`;
export const isArxivDoi = (doi: string) => doi.startsWith(ARXIV_DOI);

/** An arXiv identifier written in the request: with "arXiv:", as a link, in the old subject/number form, or bare. */
export function findArxiv(text: string): string | null {
  const marked = /(?:arxiv\s*:\s*|arxiv\.org\/(?:abs|pdf)\/)([a-z-]+(?:\.[a-z]{2})?\/\d{7}|\d{4}\.\d{4,5})/i.exec(text);
  if (marked) return marked[1]!.toLowerCase();
  const old = /(?<![\w./-])(astro-ph|cond-mat|gr-qc|hep-ex|hep-lat|hep-ph|hep-th|math-ph|math|nlin|nucl-ex|nucl-th|physics|quant-ph|q-alg|alg-geom)\/(\d{7})(?!\d)/i.exec(text);
  if (old) return `${old[1]}/${old[2]}`.toLowerCase();
  // Bare numbers: the year and month must be possible ones for this form, which began in April 2007.
  const bare = /(?<![\w./-])((?:0[7-9]|[1-3]\d)(?:0[1-9]|1[0-2])\.\d{4,5})(?:v\d+)?(?![\w/]|\.\d)/.exec(text);
  return bare ? bare[1]! : null;
}

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10 };

// Question wording around a topic or a title. A topic frame needs words that ask for papers, so that a title which is
// itself a question ("Why most published research findings are false") is left as it is.
const NOUN = "(?:papers?|articles?|studies|research|literature|publications?|reading|work)";
const KIND = "(?:(?:a few|a couple of|some|any|good|recent|key|important|useful|seminal|new|the latest|scholarly|academic|peer[- ]reviewed|scientific|research)\\s+)*";
const ABOUT = "(?:on|about|into|regarding)";
const EXAMINE = "(?:discuss(?:es|ed)?|covers?|covered|examine[sd]?|address(?:es|ed)?|stud(?:y|ies|ied)|explore[sd]?|investigate[sd]?|look(?:s|ed)? (?:at|into)|deals? with)";
const ASK = "(?:can|could|would|will) you (?:please )?(?:recommend|list|find|show|suggest|give|share|point me to) (?:me )?";
const frames = (...patterns: string[]) => patterns.map((p) => new RegExp(`^(?:${p.replaceAll(" ", "\\s+")})\\s+`, "i"));
const TOPIC_FRAMES = frames(
  `(?:what|which) ${KIND}${NOUN} (?:(?:have|has) )?(?:${EXAMINE}|(?:are|is) (?:there )?${ABOUT}|exists? ${ABOUT})`,
  `(?:is|are) there (?:any )?${KIND}(?:${NOUN}|evidence) ${ABOUT}`,
  `what (?:does|do) the (?:literature|research|evidence|science) say ${ABOUT}`,
  `what (?:has been (?:published|written|reported)|is known) ${ABOUT}`,
  `who (?:has|have) (?:studied|researched|investigated|examined|written about)`,
  `what (?:is|are) (?:some )?(?:of )?(?:the )?${KIND}(?:(?:most recent|latest|newest|current|best|main) )?${NOUN} ${ABOUT}`,
  `${ASK}${KIND}${NOUN} (?:${ABOUT}|(?:that|which) ${EXAMINE})`,
  `(?:i am|i[’']m) looking for ${KIND}${NOUN} (?:${ABOUT}|(?:that|which) ${EXAMINE})`,
  `i (?:need|want|would like) ${KIND}${NOUN} ${ABOUT}`,
  `do (?:any )?${NOUN} (?:link|connect|show|suggest|support|examine)`,
);
/** A question about one named work: what is left is its title. */
const TITLE_FRAMES = [
  /^who\s+(?:wrote|authored)\s+(.+)$/i,
  /^who\s+(?:is|are|was|were)\s+the\s+authors?\s+of\s+(.+)$/i,
  /^(?:when|where)\s+was\s+(.+?)\s+(?:first\s+)?published$/i,
  /^(?:what|which)\s+year\s+was\s+(.+?)\s+(?:first\s+)?published$/i,
  /^(?:can|could)\s+you\s+(?:please\s+)?(?:find|look\s+up|get)\s+(?:me\s+)?((?:the\s+)?(?:paper|article)\s+.+)$/i,
];
/** "Who Wrote the Dead Sea Scrolls?": written with a title's capitals, so it is a title and nothing is taken off it. */
const headline = (s: string) => {
  const long = s.split(/\s+/).filter((w) => /^\p{L}{4}/u.test(w));
  return long.length >= 3 && long.every((w) => /^\p{Lu}/u.test(w));
};

function unwrap(text: string): string {
  const asked = text.trim().replace(/[?.!\s]+$/g, "");
  if (headline(asked)) return text;
  for (const frame of TOPIC_FRAMES) if (frame.test(asked)) return asked.replace(frame, "");
  for (const frame of TITLE_FRAMES) {
    const inner = frame.exec(asked)?.[1];
    if (inner) return inner.replace(/^(?:the\s+)?(?:paper|article)\s+(?:(?:titled|called|named)\s+)?/i, "").replace(/^["“'‘](.+)["”'’]$/, "$1");
  }
  return text;
}

/** The words to search for, and the first year asked for, if any. */
/** How far back "recent" or "latest" reaches. */
export const RECENT_YEARS = 3;
/** The earliest year counted as recent when a question asks for recent or latest work; null when it does not. */
export const recentSince = (query: string, thisYear: number): number | null => (/\b(recent|recently|latest|newest)\b/i.test(query) ? thisYear - RECENT_YEARS : null);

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
  text = unwrap(text)
    .replace(/^\s*(?:please\s+)?(?:find|search for|search|show me|list|get|look up|what are)\s+/i, "")
    .replace(/^\s*(?:the\s+(?:paper|article)\s+(?:(?:titled|called|named)\s+)?|(?:paper|article)\s+(?:titled|called|named)\s+)/i, "")
    .replace(/^\s*(?:(?:(?:the\s+)?(?:recent|latest|newest)|some|any)\s+)?(?:(?:peer[- ]reviewed|scholarly|academic|research|scientific)\s+)*(?:papers?|articles?|studies|literature|publications|research)\s+(?:on|about|into|regarding)\s+/i, "")
    .replace(/\bpublished\b\s*$/i, "")
    .replace(/[?.!\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return { text: text || query.trim(), from_year: from };
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'" };
const clean = (s: unknown) => String(s ?? "").replace(/<[^>]+>/g, "").replace(/&(?:amp|lt|gt|quot|apos|#39);/g, (e) => ENTITIES[e]!).replace(/\s+/g, " ").trim();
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
    surname: clean(item.author?.[0]?.family ?? item.author?.[0]?.name),
    label: null,
  };
}

/** A DataCite record's `attributes`. DataCite records no retractions, so only a title that says so counts. */
export function fromDataCite(record: any): Paper | null {
  const title = clean(record?.titles?.[0]?.title);
  const doi = String(record?.doi ?? "").toLowerCase();
  if (!title || !doi) return null;
  const creators: any[] = record.creators ?? [];
  return {
    title,
    doi,
    year: Number(record.publicationYear) || null,
    authors: creators.slice(0, 3).map((c) => clean(c.givenName && c.familyName ? `${c.givenName} ${c.familyName}` : c.name)).filter(Boolean),
    venue: clean(typeof record.publisher === "string" ? record.publisher : record.publisher?.name) || null,
    type: isArxivDoi(doi) ? "preprint" : clean(record.types?.resourceTypeGeneral).toLowerCase() || null,
    url: `https://doi.org/${doi}`,
    retracted: /^retracted\b/i.test(title) ? true : null,
    retraction_notice_doi: null,
    cited_by: record.citationCount || null,
    sources: ["DataCite"],
    surname: clean(creators[0]?.familyName ?? String(creators[0]?.name ?? "").split(",")[0]),
    label: null,
  };
}

/** The entries of an arXiv API answer (Atom). `published_doi` is the DOI the authors gave for a published version. */
export function fromArxiv(xml: string): { paper: Paper; published_doi: string | null }[] {
  const tag = (entry: string, name: string) => clean(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(entry)?.[1]);
  return xml.split("<entry>").slice(1).flatMap((entry) => {
    const id = /arxiv\.org\/abs\/([^<\s]+?)(?:v\d+)?<\/id>/.exec(entry)?.[1];
    const title = tag(entry, "title");
    if (!id || !title) return [];
    const authors = [...entry.matchAll(/<name>([\s\S]*?)<\/name>/g)].map((m) => clean(m[1])).filter(Boolean);
    const paper: Paper = {
      title,
      doi: arxivDoi(id),
      year: Number(tag(entry, "published").slice(0, 4)) || null,
      authors: authors.slice(0, 3),
      venue: "arXiv",
      type: "preprint",
      url: `https://doi.org/${arxivDoi(id)}`,
      retracted: null,
      retraction_notice_doi: null,
      cited_by: null,
      sources: ["arXiv"],
      surname: authors[0]?.split(" ").pop() ?? "",
      label: null,
    };
    return [{ paper, published_doi: tag(entry, "arxiv:doi").toLowerCase() || null }];
  });
}

/** One record a DOI: Crossref's words first, then DataCite's, and retracted if any says so. */
export function join(a: Paper, b: Paper): Paper {
  const order = (p: Paper) => (p.sources.includes("Crossref") ? 0 : p.sources.includes("DataCite") ? 1 : 2);
  const [main, other] = order(a) <= order(b) ? [a, b] : [b, a];
  return {
    ...main,
    year: main.year ?? other.year,
    authors: main.authors.length ? main.authors : other.authors,
    venue: main.venue ?? other.venue,
    surname: main.surname || other.surname,
    retracted: main.retracted || other.retracted ? true : main.retracted ?? other.retracted,
    cited_by: main.cited_by === null && other.cited_by === null ? null : Math.max(main.cited_by ?? 0, other.cited_by ?? 0),
    sources: [...new Set([...main.sources, ...other.sources])],
  };
}

export const titleKey = (title: string) => plainTitle(title).replace(/^retracted (article )?/, "");

const PUBLISHED = new Set(["journal-article", "proceedings-article", "book-chapter", "book"]);
const preprint = (p: Paper) => isArxivDoi(p.doi) || p.type === "posted-content";

/** What a later record of the same title and first author is, beside the earliest one. */
function labelled(copy: Paper, first: Paper): Paper {
  const years = (copy.year ?? 0) - (first.year ?? 0);
  const label = PUBLISHED.has(copy.type ?? "") && preprint(first) && years >= 0 && years <= 5 ? "published version" : years > 0 ? "possible re-registration" : "another record with this title";
  return { ...copy, label };
}

/**
 * The records of one title, as separate works (by first author), each with its earliest record first. The earliest work
 * leads, unless its citation count is known and a later one is cited far more (a paper after an obscure namesake). A
 * record with no count, as arXiv's have none, is never pushed down by one that has.
 */
export function works(papers: Paper[]): Paper[][] {
  const byAuthor = new Map<string, Paper[]>();
  for (const p of papers) {
    const who = plainTitle(p.surname) || p.doi;
    byAuthor.set(who, [...(byAuthor.get(who) ?? []), p]);
  }
  const all = [...byAuthor.values()]
    .map((records) => [...records].sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || Number(preprint(b)) - Number(preprint(a)) || (b.cited_by ?? 0) - (a.cited_by ?? 0)))
    .sort((a, b) => (a[0]!.year ?? 9999) - (b[0]!.year ?? 9999));
  const known = all[0]?.[0]?.cited_by ?? null;
  const cited = (records: Paper[]) => Math.max(...records.map((p) => p.cited_by ?? 0));
  if (known === null) return all;
  const far = all.slice(1).filter((w) => cited(w) >= Math.max(100, 10 * known)).sort((a, b) => cited(b) - cited(a))[0];
  return far ? [far, ...all.filter((w) => w !== far)] : all;
}

const STOP = new Set("a an and are as at be by for from in into is it of on or the to with what which about between using via how does do recent new study studies paper papers research effect effects".split(" "));
const words = (s: string) => plainTitle(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w));
/** Words compared by their first six letters, so "microplastics" meets "microplastic". */
const stem = (w: string) => w.slice(0, 6);

/**
 * Keeps results whose title shares enough of the words asked, ordered by the sources' ranks. A title asked for exactly
 * comes first, as each work's earliest record followed by its later copies, labelled. Any other title is listed once.
 */
export function rank(text: string, lists: Paper[][], fromYear: number | null, whole = text, recentFrom: number | null = null): Paper[] {
  const asked = [...new Set(words(text).map(stem))];
  // A title equal to the request as it was typed counts too, should question wording have been taken off a real title.
  const want = new Set([plainTitle(text), plainTitle(whole)]);
  const needed = Math.max(1, Math.ceil(asked.length * 0.4));
  const scored = new Map<string, { paper: Paper; score: number }>();
  for (const list of lists) {
    list.forEach((paper, i) => {
      const held = scored.get(paper.doi);
      const score = 1 / (10 + i) + (held?.score ?? 0);
      scored.set(paper.doi, { paper: held ? join(held.paper, paper) : paper, score });
    });
  }
  const kept = [...scored.values()].filter(({ paper }) => {
    if (/^(addendum|correction|erratum|corrigendum|retraction|reply|comment|withdrawal notice|author correction|publisher correction)\b\s*(:|to|—|-|of|notice)/i.test(paper.title)) return false;
    if (fromYear && !(paper.year !== null && paper.year >= fromYear)) return false;
    if (want.has(titleKey(paper.title))) return true;
    const have = new Set(words(`${paper.title} ${paper.authors.join(" ")} ${paper.year ?? ""} ${paper.venue ?? ""}`).map(stem));
    const inTitle = new Set(words(paper.title).map(stem));
    return asked.filter((w) => have.has(w)).length >= needed && asked.some((w) => inTitle.has(w));
  });
  // How many of the results carry each word asked. A title with more of what most of them are about comes first, so
  // one that lacks the subject ("drinking water" without "microplastics") is not listed above those that have it.
  const titled = kept.map(({ paper }) => new Set(words(paper.title).map(stem)));
  const carried = new Map(asked.map((w) => [w, titled.filter((t) => t.has(w)).length / (titled.length || 1)]));
  const cover = (title: string) => {
    const have = new Set(words(title).map(stem));
    return Math.round(4 * asked.reduce((sum, w) => sum + (have.has(w) ? carried.get(w)! : 0), 0));
  };
  const titles = new Map<string, { papers: Paper[]; score: number }>();
  for (const { paper, score } of kept) {
    const k = titleKey(paper.title);
    const held = titles.get(k) ?? { papers: [], score: 0 };
    titles.set(k, { papers: [...held.papers, paper], score: Math.max(held.score, score) });
  }
  // Where recent work was asked for, it is listed before older work; a title asked word for word still comes first.
  const recent = (p: Paper) => recentFrom !== null && p.year !== null && p.year >= recentFrom;
  return [...titles.entries()]
    .sort(([k1, a], [k2, b]) => Number(want.has(k2)) - Number(want.has(k1)) || Number(b.papers.some(recent)) - Number(a.papers.some(recent)) || cover(k2) - cover(k1) || b.score - a.score)
    .flatMap(([k, { papers }]) => {
      // For a title not asked for word for word, the most cited record stands for it.
      if (!want.has(k)) return [[...papers].sort((a, b) => Number(recent(b)) - Number(recent(a)) || (b.cited_by ?? 0) - (a.cited_by ?? 0))[0]!];
      // A few words that many works use as their title read as a subject: two works of that name, then others.
      return works(papers).slice(0, plainTitle(text).split(" ").length < 5 ? 2 : undefined).flatMap(([first, ...copies]) => [first!, ...copies.slice(0, 2).map((c) => labelled(c, first!))]);
    });
}

const cite = (p: Paper) => `${p.title} (${[p.authors[0] ? `${p.authors[0]}${p.authors.length > 1 ? " et al." : ""}` : null, p.year, p.venue].filter(Boolean).join(", ")}), doi:${p.doi}${p.label ? ` [${p.label}]` : ""}${p.retracted ? " [RETRACTED]" : ""}`;

const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);

export function write(text: string, papers: Paper[], direct: boolean): { answer: string; brief: string } {
  if (!papers.length) {
    const what = direct ? `No record of the DOI ${text} was found.` : `No paper matching "${cut(text, 120)}" was found.`;
    return { answer: what, brief: cut(direct ? "No record of that DOI was found." : "No matching paper was found.", 80) };
  }
  if (direct) {
    const p = papers[0]!;
    const state = p.retracted ? `It is RETRACTED${p.retraction_notice_doi ? ` (notice doi:${p.retraction_notice_doi})` : ""}.` : p.retracted === false ? "The sources do not mark it retracted." : "No source consulted records whether it is retracted.";
    return { answer: `${cite(p)}. ${state}`, brief: cut(`${p.retracted ? "Retracted" : p.retracted === false ? "Not marked retracted" : "Found"}: ${p.title}`, 80) };
  }
  return {
    answer: `${papers.length} paper${papers.length === 1 ? "" : "s"} on "${cut(text, 120)}": ${papers.map((p, i) => `${i + 1}) ${cite(p)}`).join("; ")}.`,
    brief: cut(`${papers.length} papers; first: ${papers[0]!.title}`, 80),
  };
}
