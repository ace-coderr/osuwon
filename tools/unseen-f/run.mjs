// Scores a batch 3 miner against its cases. node tools/unseen-f/run.mjs <miner> <cases.json> <out.json> [base url]
// Only row ids, states and figures are printed and saved.
import { readFileSync, writeFileSync } from "node:fs";

const [miner, file, out, base] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const AGENT = "osuwon-check/1.0 github.com/ace-coderr/osuwon";

async function getJson(url, init) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { ...init, headers: { "user-agent": AGENT, ...init?.headers }, signal: AbortSignal.timeout(40_000) });
      return { status: r.status, body: await r.json() };
    } catch (error) {
      if (attempt === 4) return { status: 0, body: null, error: error.message };
      await new Promise((s) => setTimeout(s, 2000 * attempt));
    }
  }
}

const CHECKS = {
  // The feed's figure, read again through a node the miner does not use, at the block the miner names.
  async reserve(c, body) {
    if (c.feed === null) return body.attested_reserve === null && /no/i.test(body.answer ?? "") ? null : `expected no figure, got ${body.attested_reserve}`;
    if (body.attested_reserve === null || body.attested_reserve === undefined) return "no figure";
    if (String(body.contract ?? "").toLowerCase() !== c.feed.toLowerCase()) return `read ${body.contract}, not ${c.feed}`;
    if (body.unit !== c.unit) return `unit ${body.unit}, not ${c.unit}`;
    // Three nodes the miner does not use, in turn: a free node that stops answering is not a wrong answer.
    const call = async (data) => {
      for (const node of ["https://eth.drpc.org", "https://rpc.mevblocker.io", "https://cloudflare-eth.com"]) {
        const result = (await getJson(node, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: c.feed, data }, "0x" + Number(body.block_number).toString(16)] }) })).body?.result;
        if (result && result !== "0x") return result;
        await new Promise((s) => setTimeout(s, 1200));
      }
    };
    const [round, places] = [await call("0xfeaf968c"), await call("0x313ce567")];
    if (!round || !places) return "the checking node did not answer";
    const raw = BigInt("0x" + round.slice(2 + 64, 2 + 128)), dec = Number(BigInt(places));
    const micro = Number((raw * 1_000_000n + 10n ** BigInt(dec) / 2n) / 10n ** BigInt(dec));
    return body.attested_reserve === micro ? null : `reserve ${body.attested_reserve}, the feed holds ${micro}`;
  },
};

const PATHS = { reserve: "/reserve" };
const url = base ?? `https://osuwon-${miner}.ace-won.workers.dev`;
const results = [];
for (const c of cases) {
  const { status, body } = await getJson(`${url}${PATHS[miner]}?${new URLSearchParams(c.params)}`);
  const why = status !== 200 || !body?.answer ? `status ${status}` : await CHECKS[miner](c, body);
  results.push({ id: c.id, status, pass: why === null, ...(why ? { why } : {}) });
  console.log(c.id, why ?? "pass");
  await new Promise((s) => setTimeout(s, 1600));
}
const passed = results.filter((r) => r.pass).length;
writeFileSync(out, JSON.stringify({ miner, cases: file, at: new Date().toISOString(), passed, of: results.length, results }, null, 1) + "\n");
console.log(`${passed} of ${results.length}`);
