import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { aboutTelegraph, askOf, blocks, brief, mainTerm, read, route, topicFor } from "../src/logic.ts";

// Written for the test: not the documentation's words.
const PAGE = `---
description: test
---

# Registering as a Miner

## Step 2: Compute the YAML hash
The registry wants a **SHA-256** hash of the [YAML](x.md) file. Nodes compare it.

| Item | Amount |
|---|---|
| Bond for the first intent | $1 in test USDC |

\`\`\`
curl https://example.test
\`\`\`
`;

let caller = 0;
async function ask(question: string, text = PAGE) {
  const res = await worker.fetch(new Request(`https://m.test/knowledge?${new URLSearchParams({ question })}`, { headers: { "cf-connecting-ip": `10.6.0.${++caller}` } }), { FETCHER: async () => new Response(text) } as never);
  return { status: res.status, body: (await res.json()) as any };
}

test("a passage is quoted as it stands, with its section's link, and code is left out", async () => {
  assert.equal(blocks("miners/miner-registration", PAGE).length, 2);
  const { body } = await ask("Which hash does the registry need for a miner YAML?");
  assert.match(body.answer, /“The registry wants a SHA-256 hash of the YAML file\./);
  assert.match(body.answer, /docs\/miners\/[a-z-]+#step-2-compute-the-yaml-hash/);
  assert.equal(body.knowledge_topic, "telegraph");
  assert.ok(body.brief.length <= 80 && body.sources.length === 1);
});

test("what the pages do not hold is said plainly, and other subjects are general", async () => {
  for (const q of ["How many employees does Telegraph have?", "When will Telegraph launch on mainnet?"]) {
    const r = await ask(q);
    assert.match(r.body.answer, /does not say/, q);
    assert.deepEqual([r.status, r.body.found], [200, false]);
  }
  const general = await ask("What is the capital of France?");
  assert.equal(general.body.knowledge_topic, "general");
  assert.ok(general.body.brief.length <= 80);
  assert.match((await ask("Who are you?")).body.answer, /not Telegraph itself/);
});

test("questions are routed by titles and headings", () => {
  assert.equal(route(read("How do I register a miner?"))[0], "miners/miner-registration");
  assert.ok(route(read("How do I connect an AI agent with MCP?")).includes("using/mcp-server"));
  assert.ok(aboutTelegraph("what can you do") && !aboutTelegraph("How do I bake bread?"));
  assert.ok(brief("x ".repeat(100)).length <= 80);
});

test("a main term is answered from where the documentation says what it is, however it is asked", async () => {
  // Written for the test: not the documentation's words.
  const pages: Record<string, string> = {
    "miners/miner-overview": "# What Miners Do\n\nMiners are the ones who supply the answers. They are paid for use.\n",
    "using/escrow-inference": "# Pay from Escrow\n\nEscrow is money put down ahead of use. You deposit it once.\n",
  };
  const answer = async (q: string) => {
    const res = await worker.fetch(new Request(`https://m.test/knowledge?${new URLSearchParams({ question: q })}`, { headers: { "cf-connecting-ip": `10.6.1.${++caller}` } }), { FETCHER: async (url: string) => new Response(pages[url.split("/main/")[1]!.replace(/\.md$/, "")] ?? "# Other\n\nNothing of note is written on this page.\n") } as never);
    return (await res.json()) as any;
  };
  for (const q of ["What is a Telegraph miner?", "What is a miner?", "Define a miner in Telegraph.", "Explain what a miner is.", "What are miners?"]) assert.match((await answer(q)).answer, /^“Miners are the ones who supply the answers\. They are paid for use\.”/, q);
  for (const q of ["What does escrow mean on Telegraph?", "What is Telegraph escrow?", "What's escrow?"]) assert.match((await answer(q)).answer, /^“Escrow is money put down ahead of use\. You deposit it once\.”/, q);
  assert.equal(mainTerm(read("What is the Telegraph MCP server?").defines), "mcp");
  assert.equal(mainTerm(read("What is an evaluator adapter?").defines), null);
  assert.equal(mainTerm(read("What is the miner bond?").defines), null);
  assert.equal((await answer("What is a volcano?")).knowledge_topic, "general");
});

// Written for the test: not the documentation's words.
const VALIDATION = `# Checking a miner

| | At the start | Later |
|---|---|---|
| Where to see it | \`GET /a/{id}\` | \`GET /b?m=<slug>\` |

## Part 2
A long paragraph opens here about something else entirely. Not returning a valid response twice in this test disqualifies nobody at all.

To get back in sooner, mend the thing first. Then call the lift.
`;

test("a common how, when or where question is answered from the passage that answers it", async () => {
  const back = await ask("How does a disqualified miner get back in?", VALIDATION);
  assert.match(back.body.answer, /“To get back in sooner, mend the thing first\./);
  const where = await ask("Where can I see my miner's validation result?", VALIDATION);
  assert.match(where.body.answer, /gives this for validation and then for disqualification: “Where to see it \| GET \/a\/\{id\} \| GET \/b\?m=<slug>”/);
  assert.equal(askOf("How long is an epoch?"), "long");
  assert.equal(topicFor("How do I bake bread?"), null);
  // The passage is gone from this page, so the usual search runs instead.
  assert.doesNotMatch((await ask("How does a miner register?")).body.answer, /does the whole flow/);
});
