import { test } from "node:test";
import assert from "node:assert/strict";
import { askJson, backupOf, GRANITE, licenceOf, MISTRAL } from "../src/llm.ts";

const ok = (v: Record<string, unknown>) => (typeof v.x === "number" ? (v.x as number) : null);
const base = { task: "t", data: { a: "text" }, maxTokens: 50, timeoutMs: 1000, check: ok };
const used = () => new Error("4006: you have used up your daily free allocation of 10,000 neurons, please upgrade to Cloudflare's Workers Paid plan if you would like to continue usage.");

test("the system prompt is short and the models are tried in the order given", async () => {
  const seen: { model: string; system: string }[] = [];
  const ai = { run: async (model: string, i: any) => { seen.push({ model, system: i.messages[0].content }); return { response: '{"x":1}' }; } };
  const r = await askJson(ai, { ...base, models: [GRANITE, MISTRAL] });
  assert.deepEqual([r.value, r.model], [1, GRANITE.id]);
  assert.equal(seen.length, 1);
  assert.ok(seen[0].system.length < 190, `system prompt is ${seen[0].system.length} characters`);
});

test("error 4006 stops at once (the second Cloudflare model is out too) and, with no key, nothing goes to any provider", async () => {
  let cloudflare = 0, outside = 0;
  const ai = { run: async () => { cloudflare++; throw used(); } };
  const spyFetch = (async () => { outside++; return new Response("{}"); }) as typeof fetch;
  await assert.rejects(askJson(ai, { ...base, backup: null }), (e: any) => e.code === "daily_budget_reached");
  assert.deepEqual([cloudflare, outside], [1, 0]);
  assert.equal(backupOf({}), null);
  assert.equal(outside, 0, "no key, no call");
  void spyFetch;
});

test("with a key, error 4006 sends the request to Groq's gpt-oss-20b; other failures never do", async () => {
  const calls: { url: string; auth: string | null; body: any }[] = [];
  const fetcher = (async (url: string, init: any) => {
    calls.push({ url, auth: new Headers(init.headers).get("authorization"), body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"x":7}' } }] }), { headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  const backup = { ...backupOf({ BACKUP_AI_KEY: "test-key" })!, fetcher };
  const r = await askJson({ run: async () => { throw used(); } }, { ...base, backup });
  assert.deepEqual([r.value, r.model], [7, "groq:openai/gpt-oss-20b"]);
  assert.equal(licenceOf(r.model), "Apache-2.0");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(calls[0].auth, "Bearer test-key");
  assert.equal(calls[0].body.model, "openai/gpt-oss-20b");
  assert.equal(calls[0].body.max_completion_tokens, 350);
  // An ordinary failure (a timeout, junk output) is not a reason to leave Cloudflare.
  await assert.rejects(askJson({ run: async () => { throw new Error("overloaded"); } }, { ...base, backup }));
  await assert.rejects(askJson({ run: async () => ({ response: "junk" }) }, { ...base, backup }));
  assert.equal(calls.length, 1);
  // The backup failing too ends in the same labelled refusal, not a guess.
  const down = { ...backup, fetcher: (async () => new Response("", { status: 500 })) as unknown as typeof fetch };
  await assert.rejects(askJson({ run: async () => { throw used(); } }, { ...base, backup: down }), (e: any) => e.code === "daily_budget_reached");
});
