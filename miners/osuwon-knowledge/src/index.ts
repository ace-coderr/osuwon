import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { aboutTelegraph, best, blocks, brief, inHeadings, mainTerm, opening, PAGES, passage, quote, read, route, SELF, TERMS, topicFor, type Block } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const HOST = "raw.githubusercontent.com";
const RAW = `https://${HOST}/telegraphprotocol/telegraph-docs/main/`;
const DOCS = "https://anjoman.ai/docs/";
const LIMITS = [
  "Answers only from Telegraph's public documentation: nothing from its site's live pages, social media or the chain.",
  "The passage is found by the words it shares with the question, not by understanding it: read the linked page before relying on it.",
  "One short quotation and a link; no summary or rewording.",
  "English only.",
];
const METHOD = "Picks up to three documentation pages by their titles and headings, reads them from the documentation's public source, and quotes the passage sharing most with the question's words, with a link to its section. When too little of the question is found, it says the documentation does not say. No language model.";

const kept = new Map<string, { at: number; blocks: Block[] }>();
async function page(path: string, env: Env): Promise<Block[]> {
  const hit = env.FETCHER ? undefined : kept.get(path);
  if (hit && Date.now() - hit.at < 15 * 60_000) return hit.blocks;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await safeFetch(`${RAW}${path}.md`, { allow: [HOST], timeoutMs: 5_000, maxBytes: 120_000, headers: { "user-agent": "osuwon-knowledge/1.0 github.com/ace-coderr/osuwon" }, cacheTtl: 900, fetcher: env.FETCHER });
      if (res.status === 200) {
        const out = blocks(path, res.text);
        if (!env.FETCHER) kept.set(path, { at: Date.now(), blocks: out });
        return out;
      }
    } catch {
      // tried again below
    }
  }
  return hit?.blocks ?? [];
}

export const miner = createMiner<Env>({
  miner: "osuwon-knowledge",
  version: "1.0.0",
  intent: "TELEGRAPH_KNOWLEDGE_GENERAL",
  path: "/knowledge",
  maxBodyBytes: 4_000,
  perMinute: 40,
  deadlineMs: 20_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: [HOST], pages: PAGES.length }),
  async answer(params, env) {
    const question = requireText(params, "question", 1000);
    const inputs = { question };
    const q = read(question);
    const none = (answer: string, short: string, topic: "telegraph" | "general", sources: string[] = []) => ({
      inputs, method: METHOD, sources: [], limits: LIMITS,
      result: { answer, knowledge_topic: topic, sources, brief: short, found: false },
    });
    const found_at = (block: Block, quoted: string, lead: string) => {
      const url = `${DOCS}${block.page}${block.anchor ? `#${block.anchor}` : ""}`;
      const where = `${block.title}${block.section ? ` › ${block.section}` : ""}`;
      return {
        inputs, method: METHOD, limits: LIMITS,
        sources: [{ name: `Telegraph documentation: ${where}`, url, date: new Date().toISOString().slice(0, 19) + "Z", licence: "no licence stated: quoted briefly, with a link" }],
        result: {
          answer: `${lead}“${quoted}” (Telegraph documentation, ${where}) ${url}`,
          knowledge_topic: "telegraph" as const,
          sources: [url],
          brief: brief(quoted),
          found: true,
          page: block.title,
          section: block.section || null,
        },
      };
    };
    // "What is a miner?" asks for one of the network's own words, and is answered from where the documentation defines it.
    const term = mainTerm(q.defines);
    if (term) {
      const { page: at, holds, lead = "" } = TERMS[term]!;
      const block = (await page(at, env)).find((b) => holds.test(b.text));
      if (block) return found_at(block, opening(block.text), lead);
    }
    if (!aboutTelegraph(question) && !inHeadings(q)) {
      return none("This does not look like a question about Telegraph, and only Telegraph's documentation is read here, so no answer is given. Name Telegraph or the part of it you mean.", "Not a question about Telegraph; only Telegraph's documentation is read here.", "general");
    }

    // A common how, when, where or how-much question is answered from the passage that answers it.
    const topic = topicFor(question);
    if (topic) {
      const hit = passage(topic, await page(topic.page, env));
      if (hit) return found_at(hit.block, hit.quoted, topic.lead ?? "");
    }

    // "What is Telegraph?" asks the same as "who are you", but of the network itself.
    const itself = /^(telegraph|anjoman)( protocol)?$/.test(q.defines ?? "");
    const self = SELF.test(question) || itself;
    const paths = self ? [/how (can|do) i use/i.test(question) ? "using/consume-intelligence" : "introduction"] : route(q);
    const silent = (closest: string[]) => none(
      `Telegraph's documentation does not say, as far as this lookup can find.${closest.length ? ` The nearest page is ${DOCS}${closest[0]}` : ` Its contents page is ${DOCS}introduction`}`,
      "Telegraph's documentation does not say.", "telegraph", closest.map((p) => DOCS + p).slice(0, 1),
    );
    if (!paths.length) return silent([]);

    const all = (await Promise.all(paths.map((p) => page(p, env)))).flat();
    if (!all.length) throw upstreamError("the documentation could not be read just now; ask again");
    // A question about the assistant has no words to search by: the page's opening says what Telegraph is.
    const found = self ? (all[0] ? { block: all[0], covered: 1 } : null) : best(q, all, paths);
    if (!found) return silent(paths);

    const { block } = found;
    const quoted = quote(block.text, self ? { terms: [], wants: null, defines: null } : q);
    const lead = self && !itself ? "This is a lookup of Telegraph's documentation, not Telegraph itself. Of Telegraph, the documentation says: " : "";
    return found_at(block, quoted, lead);
  },
});

export default { fetch: miner.fetch };
