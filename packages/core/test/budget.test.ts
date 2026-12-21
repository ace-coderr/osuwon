import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { budgeted, estimateTokens, neurons, PUBLIC_LIMIT, usedToday, type Db } from "../src/budget.ts";
import { askJson, MODELS } from "../src/llm.ts";
import { createMiner } from "../src/worker.ts";

// The real statements run against SQLite, which is what D1 is.
const database = (used?: number, sql = new DatabaseSync(":memory:")): Db => {
  sql.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  if (used !== undefined) sql.prepare("INSERT INTO neurons VALUES (?, ?)").run(new Date().toISOString().slice(0, 10), used);
  return {
    prepare: (text) => ({
      bind: (...values: any[]) => {
        const statement = sql.prepare(text);
        const named = Object.fromEntries(values.map((v, i) => [`?${i + 1}`, v]));
        return { first: async () => (statement.get(named) as any) ?? null, run: async () => statement.run(named) };
      },
    }),
  };
};
const reply = { response: '{"ok":1}', usage: { prompt_tokens: 1000, completion_tokens: 100 } };
const ai = () => { const calls: string[] = []; return { calls, run: async (model: string) => (calls.push(model), reply) }; };
const input = { messages: [{ role: "user", content: "hello there" }], max_tokens: 1000 };
const ask = (a: any) => askJson(a, { task: "t", data: { d: "x" }, maxTokens: 100, timeoutMs: 1000, check: (v) => v });

test("a call is counted at what it cost, not at what was set aside", async () => {
  const db = database();
  await budgeted(ai(), db, false).run(MODELS[0].id, input);
  assert.equal(await usedToday(db), Math.round(neurons(MODELS[0].id, 1000, 100)));
});

test("others are refused from the public limit while the node may use up to 10,000", async () => {
  const db = database(PUBLIC_LIMIT - 1);
  const model = ai();
  await assert.rejects(ask(budgeted(model, db, false)), { code: "daily_budget_reached", status: 429 });
  assert.equal(model.calls.length, 0);
  assert.equal((await ask(budgeted(model, db, true))).value.ok, 1);
  await assert.rejects(ask(budgeted(model, database(9_999), true)), { status: 429 });
});

test("Cloudflare's own refusal is a 429 and the second model is not tried", async () => {
  let calls = 0;
  const spent = { run: async () => { calls++; throw new Error("4006: you have used up your daily free allocation of 10,000 neurons"); } };
  await assert.rejects(ask(spent), { code: "daily_budget_reached", status: 429 });
  assert.equal(calls, 1);
});

test("a database that is down does not stop answers", async () => {
  const broken: Db = { prepare: () => ({ bind: () => ({ first: async () => { throw new Error("D1 down"); }, run: async () => {} }) }) };
  assert.equal((await ask(budgeted(ai(), broken, false))).value.ok, 1);
});

test("the node is told apart by its address, and /health shows the count", async () => {
  const app = createMiner({
    miner: "t", version: "1", intent: "I", path: "/do", maxBodyBytes: 200, perMinute: 6, deadlineMs: 1000, health: () => ({}),
    answer: async (_p, env: any) => ({ inputs: {}, sources: [], method: "m", result: (await ask(env.AI)).value, limits: [] }),
  });
  const env = { AI: ai(), BUDGET: database(9_000), NODE_IPS: "203.0.113.7, 203.0.113.8" };
  const status = async (ip: string) => (await app.fetch(new Request("https://m.test/do", { headers: { "cf-connecting-ip": ip } }), env)).status;
  assert.deepEqual([await status("198.51.100.1"), await status("203.0.113.8")], [429, 200]);
  const health = (await (await app.fetch(new Request("https://m.test/health"), env)).json()) as any;
  assert.equal(health.budget.node_addresses, 2);
  assert.ok(health.budget.neurons_counted_today >= 9_000);
});

test("the estimate errs high on the prompts measured live", () => {
  // Digits and symbols count singly; words count a token per four letters.
  assert.equal(estimateTokens("USD 1,000.00"), 9);
  assert.ok(estimateTokens("The Supplier shall deliver 50 chairs by 1 March 2027.") >= 12);
});

const echo = (perMinute: number) =>
  createMiner({
    miner: "t", version: "1", intent: "I", path: "/do", maxBodyBytes: 200, perMinute, deadlineMs: 1000, health: () => ({}),
    answer: async () => ({ inputs: {}, sources: [], method: "m", result: {}, limits: [] }),
  });
const from = (ip: string, path = "/do?text=private") => new Request(`https://m.test${path}`, { headers: { "cf-connecting-ip": ip, "user-agent": "probe/1.0" } });

test("the node is not held to the per-address limit", async () => {
  const app = echo(2);
  const env = { NODE_IPS: "203.0.113.7", RATE_LIMITER: { limit: async () => ({ success: false }) } };
  for (let i = 0; i < 25; i++) assert.equal((await app.fetch(from("203.0.113.7"), env)).status, 200);
  assert.equal((await app.fetch(from("198.51.100.1"), env)).status, 429);
});

test("callers are written down without what they sent, and a flood only once over the limit", async () => {
  const sql = new DatabaseSync(":memory:");
  const env = { BUDGET: database(0, sql) };
  const app = echo(2);
  for (let i = 0; i < 6; i++) await app.fetch(from("198.51.100.1"), env);
  const waited: Promise<unknown>[] = [];
  await app.fetch(from("198.51.100.2", "/secret-in-path"), env, { waitUntil: (work) => void waited.push(work) });
  await Promise.all(waited);
  const rows = sql.prepare("SELECT ip, method, path, status, agent FROM calls ORDER BY rowid").all() as any[];
  assert.deepEqual(rows.map((r) => [r.ip, r.path, r.status]), [["198.51.100.1", "/do", 200], ["198.51.100.1", "/do", 200], ["198.51.100.1", "/do", 429], ["198.51.100.2", "other", 404]]);
  assert.equal(rows[0].agent, "probe/1.0");
  assert.doesNotMatch(JSON.stringify(rows), /private|secret/);
});

test("callers other than the node are held to 2,000 neurons a day, and the node keeps the rest", async () => {
  const { PUBLIC_LIMIT, DAY_LIMIT } = await import("../src/budget.ts");
  assert.equal(PUBLIC_LIMIT, 2_000);
  assert.equal(DAY_LIMIT, 10_000);
});

test("a call Cloudflare refuses with 4006 is given back to the counter; a call that fails in another way stays counted", async () => {
  const db = database(500);
  const refused = { run: async () => { throw new Error("4006: you have used up your daily free allocation of 10,000 neurons"); } };
  await assert.rejects(ask(budgeted(refused, db, false)), { code: "daily_budget_reached" });
  assert.equal(await usedToday(db), 500, "nothing was spent, so nothing stays counted");
  const slow = { run: async () => { throw new Error("overloaded"); } };
  await assert.rejects(ask(budgeted(slow, db, false)));
  assert.ok((await usedToday(db)) > 500, "an ordinary failure may have used neurons");
});
