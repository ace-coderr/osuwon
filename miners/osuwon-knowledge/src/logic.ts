// Finds the passage of Telegraph's documentation that answers a question, by the words they share. No language model.
import { PAGES } from "./pages.ts";

export { PAGES };

/** Words of our own saying what a page is about, where its headings do not. */
const HINTS: Record<string, string> = {
  introduction: "telegraph overview marketplace agents miners validators who about",
  "using/consume-intelligence": "start use request api key",
  "using/inference-paths": "delivery path pay x402 websocket",
  "using/x402-inference": "x402 402 pay request payment usdc",
  "using/api-keys": "api key account deposit limits",
  "using/mcp-server": "mcp ai agent claude cursor connect setup",
  "using/hackathon-submission-api": "hackathon season part close deadline submit entries",
  "using/daemon-signals": "daemon feed signals autonomous",
  "using/websocket-signals": "websocket stream subscribe",
  "miners/miner-registration": "register registration miner bond yaml hash sha gas wallet cost",
  "miners/miner-validation": "validation pass graded questions disqualification",
  "miners/requalify-miner": "disqualified requalify back",
  "miners/yaml-config": "yaml fields endpoint slug price",
  "miners/miner-overview": "miner earn paid routing leaderboard",
  "miners/miner-ids": "miner id transfer re-register",
  "scoring/build-a-scoring-module": "evaluator adapter scoring module wasm lora",
  "protocol/addresses-and-params": "testnet sepolia chain address contract usdc faucet bond epoch parameters",
  "protocol/roles": "agent miner validator evaluator delegator roles do does",
  "protocol/tokenomics": "token machina usdc split share fee price delegate staking",
  "protocol/how-it-works": "how works intents validation pipeline epoch daemon leaderboard",
  "using/intents": "intents prefixes kind catalog",
  "using/erc8183-jobs": "erc 8183 job contract create",
  "using/intent-schema": "intents schema list ranking",
};

const STOP = new Set("a an the and or if of on in at to for with from by is are was were be been being am do does did done i we you he she it they me us them my your our their its this that these those there here what which who whom whose how when where why can could should would will shall may might must much many some any no not get gets got getting need needs have has had happen happens work works use used using about per tell explain please telegraph anjoman protocol network date long time day today current currently new one two also so than then into onto up out more most often mean means called find apply applies anyone become make".split(" "));

// The free plan gives a request 10 ms of processor time, so a word is stemmed once and a page's words only when needed.
const STEMS = new Map<string, string>();
export function stem(word: string): string {
  let out = STEMS.get(word);
  if (out === undefined) {
    if (STEMS.size > 20_000) STEMS.clear();
    STEMS.set(word, (out = stemOf(word)));
  }
  return out;
}
function stemOf(word: string): string {
  const w = word.toLowerCase();
  if (/^regist/.test(w)) return "regist";
  if (/^disqualif/.test(w)) return "disqualif";
  if (/^(pay|paid)/.test(w)) return "pay";
  // A validator is a role and validation is a test: they are not one word.
  if (/^validator/.test(w)) return "validator";
  if (/^valid/.test(w)) return "valid";
  if (/^(pric)/.test(w)) return "price";
  if (/^(submi)/.test(w)) return "submi";
  if (/^(deleg)/.test(w)) return "deleg";
  if (/^(grad)/.test(w)) return "grade";
  if (/^(scor)/.test(w)) return "scor";
  if (/^stak/.test(w)) return "stake";
  if (/^requalif/.test(w)) return "requalify";
  if (/^withdraw/.test(w)) return "withdraw";
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.endsWith("sses")) return w.slice(0, -2);
  const one = w.length > 3 && w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us") ? w.slice(0, -1) : w;
  return one.length > 5 && one.endsWith("ing") ? one.slice(0, -3) : one;
}

export const words = (text: string) => (text.toLowerCase().match(/[a-z0-9]+(?:\.[0-9]+)?/g) ?? []).map(stem);

/** Words that satisfy one another. */
const ALSO: Record<string, string[]> = {
  bond: ["deposit"], connect: ["setup", "add", "install"], share: ["split", "cut"], close: ["until", "window", "deadline"], chain: ["sepolia"], testnet: ["sepolia"],
  faucet: ["mint", "claim"], test: ["faucet"], disqualif: ["remov"], regist: ["registry"], hash: ["sha"], earn: ["paid"], contract: ["address"], rate: ["minute"], ai: ["agent"], submi: ["submit"], cost: ["price", "fee"], fee: ["price"],
};

export interface Question {
  terms: string[];
  /** A date is required of the passage; a number or a span of time is preferred. */
  wants: "number" | "span" | "date" | "place" | null;
  how?: boolean;
  /** "What is X" asks for what X is. */
  defines: string | null;
}

export function read(question: string): Question {
  const q = question.toLowerCase();
  const terms = [...new Set((q.match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w)).map(stem).filter((w) => !STOP.has(w)))];
  const wants = /\bwhen\b|\bwhat date\b|\bwhich date\b|\bwhat day\b|\bdeadline\b/.test(q) ? "date" : /\bhow (often|long)\b/.test(q) ? "span" : /\bhow (much|many)\b|\bwhat (share|percentage|percent|fee|price|amount)\b/.test(q) ? "number" : /\bwhere\b/.test(q) ? "place" : null;
  // "Define X", "what does X mean" and "explain what an X is" ask what X is, as "what is X" does. "Telegraph X" is X.
  const named = (
    /^\s*(?:what(?:'s| is| are)(?: meant by)?|define)\s+(?:an? |the )?([a-z0-9 '-]{3,40}?)(?: on telegraph| in telegraph)?\s*[?.]?\s*$/.exec(q)?.[1] ??
    /^\s*explain what (?:an? |the )?([a-z0-9 '-]{3,40}?) (?:is|are)(?: on telegraph| in telegraph)?\s*[?.]?\s*$/.exec(q)?.[1] ??
    /^\s*what (?:does|do) (?:an? |the )?([a-z0-9 '-]{3,30}?) (?:do|mean)(?: on telegraph| in telegraph)?\s*\??\s*$/.exec(q)?.[1]
  )?.replace(/^(?:telegraph|anjoman)(?:'s)? /, "") ?? null;
  // "What is the treasury address" asks for a fact about a thing, not for what the thing is.
  // Four words or more are a question about something, not the name of a thing.
  const defines = named && named.split(" ").length <= 3 && !/ (of|for|on|in) |\b(address|price|cost|limit|period|amount|share|percentage|number|duration|deadline)$/.test(named) ? named : null;
  return { terms: defines ? terms.filter((t) => t !== "do") : terms, wants, defines, how: /\bhow (do|can|would|should) (i|we|you)\b|\bhow to\b/.test(q) };
}

/**
 * The network's main terms, and the passage of the documentation that says what each is. Only where it is and a few
 * words it must hold are kept here: the passage is read from the page when asked, and if it has gone, the usual search runs.
 */
export const TERMS: Record<string, { page: string; holds: RegExp; lead?: string }> = {
  miner: { page: "miners/miner-overview", holds: /^Miners are / },
  validator: { page: "protocol/roles", holds: /^Validators are / },
  intent: { page: "protocol/how-it-works", holds: /\bdescribed by an Intent\b/ },
  // The documentation gives an epoch's length and what happens in one, not a definition.
  epoch: { page: "miners/miner-validation", holds: /^Every epoch \(/, lead: "The documentation gives an epoch's length rather than a definition: " },
  evaluator: { page: "protocol/roles", holds: /^Evaluators / },
  escrow: { page: "using/escrow-inference", holds: /^Escrow is / },
  receipt: { page: "using/x402-inference", holds: /\bTelegraph receipt says\b/ },
  mcp: { page: "using/mcp-server", holds: /\bModel Context Protocol\b/ },
};

/** The main term a definition question asks about, if it is one. */
export function mainTerm(defines: string | null): string | null {
  const name = defines?.replace(/ server$/, "").replace(/s$/, "") ?? "";
  return Object.hasOwn(TERMS, name) ? name : null;
}

/** A passage's opening: its first sentences, at most so many words. */
export function opening(text: string, sentences = 2, max = 45): string {
  const all = text.split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])/).slice(0, sentences).join(" ").split(" ");
  return all.length <= max ? all.join(" ") : `${all.slice(0, max).join(" ")}…`;
}

export type Ask = "how" | "when" | "where" | "amount" | "long";

/** What kind of thing a question that is not a definition asks for. */
export function askOf(question: string): Ask | null {
  const q = question.toLowerCase();
  if (/\bhow (long|often)\b/.test(q)) return "long";
  if (/\bhow (much|many)\b|\bwhat (share|percentage|percent|fee|price|amount)\b|\bwhat does it cost\b/.test(q)) return "amount";
  if (/^\s*(and )?when\b|\bat what point\b/.test(q)) return "when";
  if (/^\s*(and )?where\b/.test(q)) return "where";
  return /^\s*(and )?how\b|\bhow (do|does|can|is|are|would|should|to)\b/.test(q) ? "how" : null;
}

export interface Topic {
  asks: Ask[];
  /** Every one of these is in the question. */
  all: RegExp[];
  page: string;
  /** Words the passage must hold: if it has gone from the page, the usual search runs. */
  holds: RegExp;
  /** How many of its sentences are quoted, and how many of the passages that follow it in its section. */
  sentences?: number;
  take?: number;
  lead?: string;
}

/**
 * The common how, when, where and how-much questions, each with the passage of the documentation that answers it.
 * The words shared with a question often pick a passage beside the point, so these are looked up first. Only where
 * the passage is and a few words it must hold are kept here. The first that fits a question is used.
 */
export const TOPICS: Topic[] = [
  { asks: ["how"], all: [/disqualif|requalif/, /\bback\b|requalif|return|recover|again|lift|undo|rejoin|reinstat/], page: "miners/miner-validation", holds: /^To get back in sooner/ },
  { asks: ["where"], all: [/disqualif/], page: "miners/miner-validation", holds: /^Check your status with/ },
  { asks: ["when", "how"], all: [/disqualif/], page: "miners/miner-validation", holds: /^Not returning a valid response/ },
  { asks: ["where"], all: [/validation|validated|verdict|passed/, /miner|registration|validation/], page: "miners/miner-validation", holds: /^Where to see it/, lead: "The documentation's table gives this for validation and then for disqualification: " },
  { asks: ["how", "when"], all: [/validat(ed|ion)\b/, /miner|registration/], page: "miners/miner-validation", holds: /^A new registration\. Once the node/, sentences: 3 },
  { asks: ["how"], all: [/\b(update|change|edit)/, /miner|yaml|floor price/], page: "miners/miner-registration", holds: /^Use updateMiner to change/ },
  { asks: ["when"], all: [/regist/, /\bopens?\b/], page: "miners/miner-registration", holds: /registration opens when/ },
  { asks: ["amount"], all: [/regist|\bbond\b/, /miner|\bbond\b/], page: "miners/miner-registration", holds: /\$1 for the first intent, \$0\.10/ },
  { asks: ["how"], all: [/\bregister|registration\b|become a miner/, /miner/], page: "miners/miner-registration", holds: /does the whole flow for you/, take: 3 },
  { asks: ["how"], all: [/\brank|leaderboard/], page: "protocol/how-it-works", holds: /^Miners are selected using/ },
  { asks: ["amount", "when"], all: [/payment|split|\bshare\b|percent|\bpaid\b|payout/, /miner|validator|evaluator|payment/], page: "miners/miner-overview", holds: /payment is split on chain/ },
  { asks: ["how", "when"], all: [/\bbond\b/, /withdraw|back|return|refund|release|deregist/], page: "miners/miner-registration", holds: /^Deregistering releases your bond/ },
  { asks: ["how"], all: [/\b(fund|deposit|top ?up)/, /escrow/], page: "using/escrow-inference", holds: /^Approve the Diamond for the USDC/, lead: "The steps are commands on the page; of them it says: " },
  { asks: ["amount"], all: [/validator/, /stake|machina/], page: "protocol/roles", holds: /staked MACHINA to rank in the top-64/, lead: "The documentation gives no fixed amount. It says a validator needs: " },
  { asks: ["where", "how"], all: [/miner id\b|registration id\b/], page: "miners/miner-ids", holds: /dry run in Step 4 prints it/ },
  { asks: ["how", "where"], all: [/\bclaim|withdraw/, /earn|payment|usdc|reward|payout/], page: "miners/miner-overview", holds: /^Your USDC is not pushed to you/ },
  { asks: ["how"], all: [/\bearn|get(s)? paid|make(s)? money/, /miner/], page: "miners/miner-overview", holds: /^Miners earn exclusively from demand/, take: 3 },
  { asks: ["how"], all: [/\bpay(s|ing)?\b/, /x402/], page: "using/x402-inference", holds: /^x402 is an HTTP-native payment protocol/ },
  { asks: ["how"], all: [/\bpay(s|ing)?\b/, /request|\bask\b|agent|\bcall\b|x402|inference/], page: "protocol/roles", holds: /^Pay the signal price in USDC/ },
  { asks: ["amount"], all: [/request|\bask\b|\bcall\b|x402/, /cost|price|charge|pay/], page: "using/x402-inference", holds: /amount field is in 6-decimal/, sentences: 2 },
  { asks: ["long"], all: [/\bepochs?\b/], page: "protocol/addresses-and-params", holds: /^Epoch duration/ },
  { asks: ["when"], all: [/submi|hackathon|season|deadline/, /close|\bend|deadline|open|start|submi/], page: "using/hackathon-submission-api", holds: /takes submissions from/ },
  { asks: ["where", "how"], all: [/usdc|faucet/, /\bget\b|faucet|claim|mint|obtain|\bfind\b/], page: "protocol/addresses-and-params", holds: /^Test USDC\./, sentences: 3 },
];

export function topicFor(question: string): Topic | null {
  const asked = askOf(question), q = question.toLowerCase();
  return (asked && TOPICS.find((t) => t.asks.includes(asked) && t.all.every((r) => r.test(q)))) || null;
}

/** The passage a topic names, and the words of it to quote. Passages set apart on the page are parted by "…". */
export function passage(topic: Topic, all: Block[]): { block: Block; quoted: string } | null {
  const at = all.findIndex((b) => topic.holds.test(b.text));
  if (at < 0) return null;
  const block = all[at]!;
  // Quoted from the sentence that holds the words, so that a long paragraph's answer is not cut off.
  const from = block.text.split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])/);
  const parts = [opening(from.slice(Math.max(0, from.findIndex((s) => topic.holds.test(s)))).join(" "), topic.sentences ?? 2, 55)];
  for (let i = at + 1; i <= at + (topic.take ?? 0) && all[i]?.section === block.section; i++) {
    const next = opening(all[i]!.text);
    if (`${parts.join(" ")} ${next}`.split(" ").length > 55) break;
    parts.push(next);
  }
  return { block, quoted: parts.join(" … ") };
}

export const SELF = /\b(who|what) are you\b|\bwhat (can|do) you do\b|\bhow (can|do) i use you\b|\babout yourself\b|\bwhat is your name\b|\bwhat's your name\b|\bwhat are you (able|capable)\b/i;
const OURS = /\b(telegraph|anjoman|machina|miners?|intents?|validators?|evaluators?|adapters?|wasm|yaml|epochs?|bounty|bounties|hackathon|season (ii|2|two)|x402|escrow|leaderboard|daemon|signals?|alexandria|truthwire|trustfilter|scholarguard|reviewradar|testnet|mainnet|usdc|requalify\w*|disqualif\w*|delegat\w*|erc-?8183|slug|api keys?|faucet|protocol|unbonding|stak(e|ed|ing)|diamond|scoring|evaluation (data|pool|material)|upload(ed)?|treasury address|chain id)\b/i;
export const aboutTelegraph = (q: string) => SELF.test(q) || OURS.test(q);
/** A question whose every word, two or more, is in one page's headings is about that page though it names nothing. */
export const inHeadings = (q: Question) => q.terms.length >= 2 && PAGES.some(([, title, headings]) => { const has = new Set(words(`${title} ${headings}`)); return q.terms.every((t) => has.has(t)); });

let PAGE_WORDS: { path: string; headings: string; t: Set<string>; h: Set<string>; k: Set<string> }[] | undefined;
const pageWords = () => (PAGE_WORDS ??= PAGES.map(([path, title, headings]) => ({ path, headings, t: new Set(words(title)), h: new Set(words(headings)), k: new Set(words(HINTS[path] ?? "")) })));

/** The pages most likely to hold an answer, best first. */
export function route(q: Question, howMany = 3): string[] {
  const scored = pageWords().map(({ path, headings, t, h, k }) => {
    let score = 0;
    for (const term of q.terms) {
      const any = [term, ...(ALSO[term] ?? [])];
      const hit = (s: Set<string>) => any.some((w) => s.has(w));
      score += (hit(t) ? 3 : 0) + (hit(h) ? 1.5 : 0) + (hit(k) ? 2.5 : 0);
    }
    // For "what is X", a page with a heading that opens with X is likely to define it.
    if (q.defines && headings.split("; ").some((each) => words(each)[0] === stem(q.defines!))) score += 2;
    return { path, score };
  });
  return scored.filter((p) => p.score > 0).sort((a, b) => b.score - a.score).slice(0, howMany).map((p) => p.path);
}

export interface Block {
  page: string;
  title: string;
  section: string;
  anchor: string;
  text: string;
  lower: string;
  /** The passage's words, worked out when first asked for. */
  readonly has: Set<string>;
  around: Set<string>;
  /** The first passage under its heading. */
  lead: boolean;
}

const marked = /[[*`<_]/;
const plain = (s: string) => (marked.test(s) ? unmarked(s) : s.replace(/\s+/g, " ").trim());
// Tags are taken out, but not "<slug>" and the like inside code, which is part of what the page says.
const untagged = (s: string) => s.split(/(`[^`]*`)/).map((part, i) => (i % 2 ? part : part.replace(/<[^>\s][^>]*>/g, ""))).join("");
const unmarked = (s: string) => untagged(s.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")).replace(/\*\*|__|`/g, "").replace(/(?<![\w*])\*(?=\S)|(?<=\S)\*(?![\w*])/g, "").replace(/\s+/g, " ").trim();
export const anchorOf = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9 -]/g, "").trim().replace(/ /g, "-");

/** A page's Markdown as passages: paragraphs, list items and table rows, each knowing its heading. Code is left out. */
export function blocks(path: string, markdown: string): Block[] {
  const lines = markdown.replace(/\r/g, "").replace(/^---\n[\s\S]*?\n---\n/, "").split("\n");
  const out: Block[] = [];
  const headed = new Map<string, Set<string>>();
  let title = PAGES.find((p) => p[0] === path)?.[1] ?? path, h2 = "", h3 = "", kept: string[] = [], code = false, lead = true;
  const flush = () => {
    const text = plain(kept.join(" "));
    kept = [];
    if (text.length < 25) return;
    const section = [h2, h3].filter(Boolean).join(" › ");
    const heading = `${title} ${section}`;
    let around = headed.get(heading);
    if (!around) headed.set(heading, (around = new Set(words(heading))));
    let has: Set<string> | undefined;
    out.push({ page: path, title, section, anchor: h3 || h2 ? anchorOf(h3 || h2) : "", text, lower: text.toLowerCase(), get has() { return (has ??= new Set(words(text))); }, around, lead });
    lead = false;
  };
  for (const [at, line] of lines.entries()) {
    if (/^\s*(```|~~~)/.test(line)) { flush(); code = !code; continue; }
    if (code) continue;
    const head = /^(#{1,4}) (.*)$/.exec(line);
    if (head) {
      flush();
      lead = true;
      if (head[1] === "#") title = plain(head[2]!);
      else if (head[1] === "##") { h2 = plain(head[2]!); h3 = ""; }
      else h3 = plain(head[2]!);
      continue;
    }
    if (!line.trim() || /^\s*\|[\s:|-]+\|\s*$/.test(line) || /^\s*</.test(line)) { flush(); continue; }
    // A table's header row only names its columns.
    if (/^\s*\|/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[at + 1] ?? "")) { flush(); continue; }
    if (/^\s*\|/.test(line)) { flush(); kept = [line.replace(/^\s*\||\|\s*$/g, "").split("|").map((c) => c.trim()).filter(Boolean).join(" | ")]; flush(); continue; }
    if (/^\s*([-*+]|\d+\.) /.test(line)) flush();
    kept.push(line.replace(/^\s*(>\s?)+/, "").replace(/^\s*([-*+]|\d+\.) /, ""));
  }
  flush();
  return out;
}

/** Words that say where something is to be had. */
const PLACE = /\b(faucet|claim|mint|download|dashboard|sign in|repository)\b/i;

const DATE = /\b(\d{1,2} (january|february|march|april|may|june|july|august|september|october|november|december)|(january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}|20\d\d-\d\d-\d\d|(january|february|march|april|june|july|august|september|october|november|december) 20\d\d)/i;

export interface Found {
  block: Block;
  /** The share of the question's words, rarer ones counting for more, that the passage and its headings hold. */
  covered: number;
}

/** `order` is the pages as they were picked, the likeliest first. */
export function best(q: Question, all: Block[], order: string[] = []): Found | null {
  if (!q.terms.length || !all.length) return null;
  // A passage can hold a word only if its letters are there, which is far cheaper to ask than splitting it into words.
  const start = (w: string) => (w === "pay" ? "pa" : w.length <= 3 ? w : w.slice(0, Math.max(3, w.length - 2)));
  const starts = new Map(q.terms.map((t) => [t, [t, ...(ALSO[t] ?? [])].map(start)]));
  const holds = (b: Block, term: string) => starts.get(term)!.some((s) => b.lower.includes(s)) && [term, ...(ALSO[term] ?? [])].some((w) => b.has.has(w));
  const near = (b: Block, term: string) => [term, ...(ALSO[term] ?? [])].some((w) => b.around.has(w));
  const weight = new Map(q.terms.map((t) => [t, Math.log(1 + all.length / (1 + all.filter((b) => holds(b, t) || near(b, t)).length))]));
  const total = [...weight.values()].reduce((a, b) => a + b, 0);
  let found: (Found & { score: number }) | null = null;
  for (const [index, block] of all.entries()) {
    if (q.wants === "date" && !DATE.test(block.text)) continue;
    let score = 0, covered = 0;
    for (const term of q.terms) {
      const w = weight.get(term)!;
      if (holds(block, term)) { score += w; covered += w; }
      if (near(block, term)) { score += 0.5 * w; if (!holds(block, term)) covered += w; }
    }
    // A passage that holds too little of the question is not an answer, however it scores.
    if (!score || covered / total < 0.62) continue;
    const held = q.terms.some((t) => holds(block, t));
    if (order[0] === block.page) score += 0.5 * total;
    if (q.defines) {
      // "What is X" is answered only by a passage that says what X is: one that opens with it, sits under a heading
      // of that name, or defines it in so many words. A passing mention is not an answer.
      const name = q.defines.replace(/[^a-z0-9 -]/g, "").replace(/s$/, "");
      const said = new RegExp(`(^|[.!?] )(an? |the )?${name}s? (is|are|means)\\b|\\b(defined as|described by|called) (an? |the )?${name}`, "i").test(block.text);
      const wanted = words(name), heading = new Set(words(block.section.split(" › ").at(-1) || block.title)), start = new Set(words(block.text.slice(0, 28)));
      const headed = block.lead && wanted.every((w) => heading.has(w));
      if (!said && !headed && !wanted.every((w) => start.has(w))) continue;
      // A heading that is the thing itself counts for more than one that only mentions it.
      const inHeading = [...heading].filter((w) => !STOP.has(w)).length;
      score += (said ? total : 0) + (headed ? 1.5 * total * Math.min(1, wanted.length / Math.max(1, inHeading)) : 0);
    }
    if (q.wants === "number" && /[$%]\s?\d|\d\s?(%|usdc|questions|epochs)/i.test(block.text)) score += 0.3 * total;
    if (q.wants === "span" && /\d\s?(seconds?|minutes?|hours?|days?|weeks?|epochs?)\b/i.test(block.text)) score += 0.6 * total;
    const address = q.terms.some((t) => t === "contract" || t === "address");
    if (q.wants === "place" && !address && held && PLACE.test(block.text)) score += 0.5 * total;
    // Asked for a contract's address, the answer is a passage holding one, best the row that opens with its name.
    if (address && held && /0x[0-9a-fA-F]{40}/.test(block.text)) {
      const start = new Set(words(block.text.slice(0, 28)));
      score += total + (q.terms.some((t) => start.has(t)) ? total : 0) + (block.text.includes(" | ") ? 0.3 * total : 0);
    }
    // The opening of a section headed by what was asked is where it is explained.
    const last = words(block.section.split(" › ").at(-1) ?? "");
    if (block.lead) for (const term of q.terms) if (last.includes(term)) score += 0.7 * weight.get(term)!;
    // A page about the thing asked how to do opens by saying how.
    if (q.how && order[0] === block.page && block.lead && !block.section) score += 1.2 * total;
    // "How do I X" is answered where a section headed X begins, if that section is more particular than its page.
    if (q.how && block.lead && q.terms.some((t) => last.includes(t) && !words(block.title).includes(t) && weight.get(t)! >= 0.8 * Math.max(...weight.values()))) score += total;
    if (q.wants === "span" && /\b(duration|interval|period)\b/i.test(block.text)) score += total;
    // Long passages hold more words by chance; a page's opening ones say what it is about.
    score /= 1 + Math.max(0, block.text.length - 320) / 900;
    // A scrap of a list says little on its own.
    if (block.text.length < 60 && !block.text.includes(" | ")) score *= 0.6;
    score += index === 0 && q.defines ? 0.5 * total : 0;
    if (!found || score > found.score) found = { block, covered: covered / total, score };
  }
  return found;
}

/** At most two sentences and 45 words of a passage, those that share most with the question, as they stand in it. */
export function quote(text: string, q: Question): string {
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])/);
  const hits = (s: string) => { const has = new Set(words(s)); return q.terms.filter((t) => [t, ...(ALSO[t] ?? [])].some((w) => has.has(w))).length + (q.wants === "place" ? (PLACE.test(s) ? 1.5 : 0) : q.wants && /\d/.test(s) ? 1.5 : 0); };
  let at = 0;
  sentences.forEach((s, i) => { if (hits(s) > hits(sentences[at]!)) at = i; });
  let picked = sentences[at]!;
  const next = sentences[at + 1];
  if (next && `${picked} ${next}`.split(" ").length <= 40) picked = `${picked} ${next}`;
  const all = picked.split(" ");
  return all.length <= 45 ? picked : `${all.slice(0, 45).join(" ")}…`;
}

/** One plain line of at most 80 characters from the quoted words. */
export function brief(quoted: string): string {
  const first = quoted.split(/(?<=[.!?])\s/)[0]!.replace(/…$/, "");
  if (first.length <= 80) return first;
  const clause = first.split(/(?:[;:]| — |\. )/)[0]!;
  if (clause.length >= 25 && clause.length <= 79) return `${clause}.`;
  const cut = first.slice(0, 78);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}
