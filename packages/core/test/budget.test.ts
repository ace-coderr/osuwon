import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { ADDRESS_LIMIT, budgeted, estimateTokens, neurons, PUBLIC_LIMIT, REVIEWER_LIMIT, usedToday, type Db } from "../src/budget.ts";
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
const day = new Date().toISOString().slice(0, 10);
const put = (sql: DatabaseSync, row: string, used: number) => sql.prepare("INSERT INTO neurons VALUES (?, ?)").run(row, used);
const held = (sql: DatabaseSync, row: string) => Math.round(Number(sql.prepare("SELECT used FROM neurons WHERE day = ?").get(row)?.used ?? 0));
const someone = { address: "198.51.100.1" };
const reply = { response: '{"ok":1}', usage: { prompt_tokens: 1000, completion_tokens: 100 } };
const ai = () => { const calls: string[] = []; return { calls, run: async (model: string) => (calls.push(model), reply) }; };
const input = { messages: [{ role: "user", content: "hello there" }], max_tokens: 1000 };
const ask = (a: any) => askJson(a, { task: "t", data: { d: "x" }, maxTokens: 100, timeoutMs: 1000, check: (v) => v });

test("a call is counted at what it cost, not at what was set aside", async () => {
  const db = database();
  await budgeted(ai(), db, someone).run(MODELS[0].id, input);
  assert.equal(await usedToday(db), Math.round(neurons(MODELS[0].id, 1000, 100)));
});

test("the public, one address and the reviewer each have a ceiling, and the node is held only to the day's", async () => {
  const sql = new DatabaseSync(":memory:");
  const db = database(undefined, sql);
  const model = ai();
  const refused = async (caller: any, store = db) => assert.rejects(ask(budgeted(model, store, caller)), { code: "daily_budget_reached", status: 429 });
  const answered = async (caller: any) => assert.equal((await ask(budgeted(model, db, caller))).value.ok, 1);

  put(sql, `${day}|ip|${someone.address}`, ADDRESS_LIMIT - 1);
  await refused(someone);
  await answered({ address: "198.51.100.2" });

  sql.prepare("UPDATE neurons SET used = ? WHERE day = ?").run(PUBLIC_LIMIT - 1, `${day}|public`);
  await refused({ address: "198.51.100.3" });
  assert.equal(held(sql, `${day}|ip|198.51.100.3`), 0, "a refused call leaves nothing counted");
  await answered("reviewer");
  await answered("node");

  sql.prepare("UPDATE neurons SET used = ? WHERE day = ?").run(REVIEWER_LIMIT - 1, `${day}|reviewer`);
  await refused("reviewer");

  const full = database(9_999);
  for (const caller of ["node", "reviewer", someone]) await refused(caller, full);
});

test("the addresses counted on earlier days are cleared", async () => {
  const sql = new DatabaseSync(":memory:");
  const db = database(undefined, sql);
  put(sql, "2000-01-01|ip|192.0.2.1", 5);
  put(sql, "2000-01-01", 5);
  await budgeted(ai(), db, someone).run(MODELS[0].id, input);
  assert.deepEqual([held(sql, "2000-01-01|ip|192.0.2.1"), held(sql, "2000-01-01")], [0, 5]);
});

test("Cloudflare's own refusal is a 429 and the second model is not tried", async () => {
  let calls = 0;
  const spent = { run: async () => { calls++; throw new Error("4006: you have used up your daily free allocation of 10,000 neurons"); } };
  await assert.rejects(ask(spent), { code: "daily_budget_reached", status: 429 });
  assert.equal(calls, 1);
});

test("a database that is down does not stop answers", async () => {
  const broken: Db = { prepare: () => ({ bind: () => ({ first: async () => { throw new Error("D1 down"); }, run: async () => {} }) }) };
  assert.equal((await ask(budgeted(ai(), broken, someone))).value.ok, 1);
});

test("the node is told apart by its address, and /health shows the count", async () => {
  const app = createMiner({
    miner: "t", version: "1", intent: "I", path: "/do", maxBodyBytes: 200, perMinute: 6, deadlineMs: 1000, health: () => ({}),
    answer: async (_p, env: any) => ({ inputs: {}, sources: [], method: "m", result: (await ask(env.AI)).value, limits: [] }),
  });
  const sql = new DatabaseSync(":memory:");
  const env = { AI: ai(), BUDGET: database(9_000, sql), NODE_IPS: "203.0.113.7, 203.0.113.8" };
  put(sql, `${day}|public`, PUBLIC_LIMIT);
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

test("the reviewer key gives its holder a separate share and a higher rate", async () => {
  const sql = new DatabaseSync(":memory:");
  const app = createMiner({
    miner: "t", version: "1", intent: "I", path: "/do", maxBodyBytes: 200, perMinute: 2, deadlineMs: 1000, health: () => ({}),
    answer: async (_p, env: any) => ({ inputs: {}, sources: [], method: "m", result: (await ask(env.AI)).value, limits: [] }),
  });
  // No usage in the reply, so each call stays counted at the small amount set aside: the rate is what is tested.
  const env = { AI: { run: async () => ({ response: reply.response }) }, BUDGET: database(0, sql), REVIEWER_KEY: "right-key", RATE_LIMITER: { limit: async () => ({ success: true }) } };
  put(sql, `${day}|public`, PUBLIC_LIMIT);
  const status = async (key?: string) =>
    (await app.fetch(new Request("https://m.test/do", { headers: { "cf-connecting-ip": "198.51.100.9", ...(key && { "x-reviewer-key": key }) } }), env)).status;
  assert.deepEqual([await status(), await status("wrong-key")], [429, 429]);
  for (let i = 0; i < 60; i++) assert.equal(await status("right-key"), 200);
  assert.equal(await status("right-key"), 429, "61st request in the minute");
  assert.ok(held(sql, `${day}|reviewer`) > 0);
  const health = (await (await app.fetch(new Request("https://m.test/health"), env)).json()) as any;
  assert.equal(health.reviewer_key, true);
  assert.doesNotMatch(JSON.stringify(health), /right-key/);
});

test("a miner that asks for it has each refusal's code and reason written down, and nothing the caller sent", async () => {
  const sql = new DatabaseSync(":memory:");
  const env = { BUDGET: database(0, sql) };
  const app = createMiner({
    miner: "t", version: "1", intent: "I", path: "/do", maxBodyBytes: 200, perMinute: 50, deadlineMs: 1000, logRefusals: ["text"], health: () => ({}),
    answer: async () => ({ inputs: {}, sources: [], method: "m", result: {}, limits: [] }),
  });
  const send = (body: string, path = "/do") => app.fetch(new Request(`https://m.test${path}`, { method: "POST", body, headers: { "cf-connecting-ip": "198.51.100.5", "content-type": "application/json" } }), env);
  await send("secret, not json");
  await send(JSON.stringify({ text: { a: "secret" } }));
  await send(JSON.stringify({ 'secret" must be "': { a: 1 } }));
  await send("x".repeat(300));
  await send("{}", "/secret");
  await send("{}");
  const rows = sql.prepare("SELECT status, code, reason FROM calls ORDER BY rowid").all() as any[];
  assert.deepEqual(rows.map((r) => [r.status, r.code, r.reason]), [
    [400, "invalid_input", "body is not valid JSON"],
    [400, "invalid_input", 'parameter "text" must be a string'],
    [400, "invalid_input", "a parameter must be a string"],
    [413, "input_too_large", "body is over 200 bytes"],
    [404, "not_found", "use /do or /health"],
    [200, null, null],
  ]);
  assert.doesNotMatch(JSON.stringify(rows), /secret/);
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
  await assert.rejects(ask(budgeted(refused, db, someone)), { code: "daily_budget_reached" });
  assert.equal(await usedToday(db), 500, "nothing was spent, so nothing stays counted");
  const slow = { run: async () => { throw new Error("overloaded"); } };
  await assert.rejects(ask(budgeted(slow, db, someone)));
  assert.ok((await usedToday(db)) > 500, "an ordinary failure may have used neurons");
});
