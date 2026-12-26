import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { compare, nameFromText, oneEdit, parseLine } from "../src/logic.ts";
import { core, shardOf, canon, words } from "../src/names.ts";
import { changed, index, ofac, uk } from "../../../tools/screening/build.mjs";
import { createHash } from "node:crypto";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

// Made-up entries: no real person or company.
const OFAC = `101,"ZORVAN, Mikhail Petrovich","individual","TEST] [TEST2",-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,"a.k.a. 'MISHKA'."
102,"BLUE HARBOR TRADING CO., LTD.",-0- ,"TEST",-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- 
`;
const ALT = `101,1,"aka","ZORVAN, Michail",-0- 
`;
const UK = `Report Date: 23-Dec-2026
Unique ID,Name 1,Name 2,Name 3,Name 4,Name 5,Name 6,Name type,Alias strength,Regime Name,Designation Type,Date Designated
TST0001,Mikhail,Petrovich,,,,ZORVAN,Primary Name,,The Testland (Sanctions) (EU Exit) Regulations 2020,Individual,29/06/2022
TST0002,Quéralt,,,,,"DÖNMEZ, Senior",Primary Name,,The Testland (Sanctions) Regulations,Individual,01/02/2023
`;
const lines = [...ofac(OFAC, ALT, "O"), ...uk(UK).entries];
const shards = index(lines);
const store = new Map<string, string>([...shards.map((s, i) => [`s:${i}`, s] as [string, string]), ["meta", JSON.stringify({ version: "t", built_at: "2026-12-26T00:00:00Z", lists: [{ code: "O", date: "2026-12-18", names: 4 }, { code: "U", date: "2026-12-23", names: 2 }] })]]);
let caller = 0;
const ask = async (name: string) => {
  const res = await worker.fetch(new Request(`https://m.test/screen?name=${encodeURIComponent(name)}`, { headers: { "cf-connecting-ip": `10.0.5.${++caller}` } }), { LISTS: { get: async (k: string) => store.get(k) ?? null, put: async () => {} } as any });
  return { status: res.status, body: (await res.json()) as any };
};

test("the list files are read, weak aliases marked and nothing but names kept", () => {
  assert.deepEqual(lines.map((l) => [l.list, l.entry, l.kind]).slice(0, 3), [["O", "101", "p"], ["O", "101", "w"], ["O", "102", "p"]]);
  assert.equal(lines.find((l) => l.entry === "TST0001")!.designated, "2022-06-29");
  assert.ok(!shards.join("").includes("MISHKA\tx"));
});

test("accents, order, punctuation and company forms do not matter for an exact match", async () => {
  for (const name of ["Mikhail Petrovich Zorvan", "zorvan, mikhail petrovich", "Míkhail  Petrovich ZÓRVAN", "Is Mikhail Petrovich Zorvan on a sanctions list?", "Blue Harbor Trading", "Blue Harbor Trading Ltd", "Queralt Donmez Senior"]) {
    const { body } = await ask(name);
    assert.equal(body.matched, true, name);
    assert.equal(body.match_score, 1);
  }
});

test("an entry is shown once with its list, number and list date, and the hash holds", async () => {
  const { body } = await ask("Mikhail Petrovich Zorvan");
  assert.deepEqual(body.matches.map((m: any) => [m.list, m.entry, m.list_date, m.match]), [["OFAC SDN", "101", "2026-12-18", "exact"], ["UK Sanctions List", "TST0001", "2026-12-23", "exact"]]);
  assert.equal(await verifyEnvelope(body), true);
});

test("a similar name is only possible, and no one is called sanctioned on it", async () => {
  for (const name of ["Mikhail Zorvan", "Michail Petrovich Zorvan Junior", "Mikhail Petrovich Zorvin", "Mishka", "Zorvan"]) {
    const { body } = await ask(name);
    assert.equal(body.matched, false, name);
    assert.ok(!body.matches.some((m: any) => m.match === "exact"), name);
    assert.doesNotMatch(body.answer, /\bis sanctioned\b(?!\.)|^Yes/);
  }
  assert.equal((await ask("Mikhail Zorvan")).body.matches[0].match, "possible");
  assert.ok((await ask("Zorvan")).body.matches.length > 0);
  assert.equal((await ask("Harbor Inc")).body.matches.length, 0);
});

test("a name on no list is said to be on none", async () => {
  const { body } = await ask("Fenwick Quillen Stores");
  assert.deepEqual([body.matched, body.matches.length, body.match_score], [false, 0, 0]);
  assert.match(body.answer, /^No match: "Fenwick Quillen Stores" is not on the/);
});

test("the name is read out of a question, and one letter apart is one edit", () => {
  assert.equal(nameFromText("Is Nicolás Maduro Moros on a sanctions list?"), "Nicolás Maduro Moros");
  assert.equal(nameFromText("Check whether Acme Ltd is currently on the OFAC SDN list"), "Acme Ltd");
  assert.equal(nameFromText("Is Acme sanctioned?"), "Acme");
  assert.equal(nameFromText("Are there sanctions on Acme Bank?"), "Acme Bank");
  assert.equal(nameFromText("Union Bank"), "Union Bank");
  assert.deepEqual([oneEdit("zorvan", "zorvin"), oneEdit("zorvan", "zorva"), oneEdit("zorvan", "zovran"), oneEdit("zorvan", "morgan"), oneEdit("ali", "ala")], [true, true, true, false, false]);
});

test("a word of particles only still finds its shard", () => {
  assert.deepEqual(core(words("Al Bin")), ["al", "bin"]);
  assert.equal(shardOf(canon("mohammed")), shardOf("muhammad"));
  assert.equal(compare(["x"], parseLine(" y z \tY Z\tp\tO\t1\ti\t\t")), null);
});

test("a refresh writes only the shards that differ from those stored", () => {
  const digest = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);
  const before = ["alpha", "beta", "gamma"];
  assert.deepEqual(changed(before).map((p) => p.key), ["s:0", "s:1", "s:2"]);
  assert.deepEqual(changed(["alpha", "beta two", "gamma"], before.map(digest)), [{ key: "s:1", value: "beta two" }]);
  assert.deepEqual(changed(before, before.map(digest)), []);
});
