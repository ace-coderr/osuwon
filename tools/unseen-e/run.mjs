// Scores one of the second batch's miners against its twenty cases: node run.mjs <name> <base url> [out.json] [set]
// The cases and these checks were committed before the code they score was written. Each truth is read here, with its own code,
// from the chain or the public record itself: for Ethereum, Base and Arbitrum through Nodies, which no miner here reads.
import { readFileSync, writeFileSync } from "node:fs";

const [name, base, out, set = name] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(new URL(`${set}.json`, import.meta.url), "utf8"));
const PATHS = { gas: "/gas", balance: "/balance", supply: "/supply", hashprice: "/hashprice" };
const UA = "research-client/1.0 github.com/ace-coderr/osuwon";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(url, init = {}) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { ...init, headers: { "user-agent": UA, ...init.headers }, signal: AbortSignal.timeout(40_000) });
      const text = await res.text();
      try { return { status: res.status, body: JSON.parse(text) }; } catch { return { status: res.status, body: text }; }
    } catch (error) {
      if (i === 4) throw error;
      await sleep(3000);
    }
  }
}
const eq = (wrong, label, got, want) => { if (got !== want) wrong.push(`${label}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
const near = (wrong, label, got, want, relative) => { if (!(typeof got === "number" && Math.abs(got - want) <= Math.abs(want) * relative + 1e-9)) wrong.push(`${label}: ${JSON.stringify(got)}, the source gives ${want}`); };

const TRUTH = {
  1: "https://ethereum-public.nodies.app", 8453: "https://base-public.nodies.app", 42161: "https://arbitrum-one-public.nodies.app",
  10: "https://optimism-rpc.publicnode.com", 137: "https://poly.api.pocket.network", 56: "https://bsc-dataseed.bnbchain.org", 43114: "https://avax.api.pocket.network",
};
async function rpc(chain, method, params = []) {
  for (let i = 0; ; i++) {
    const { body } = await request(TRUTH[chain], { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    if (body?.result !== undefined) return body.result;
    if (i === 4) throw new Error(`truth ${method} on ${chain}: ${JSON.stringify(body).slice(0, 120)}`);
    await sleep(2000);
  }
}
const hex = (n) => "0x" + n.toString(16);
const units = (raw, decimals) => Number(raw) / 10 ** decimals;
const call = (chain, to, data, block) => rpc(chain, "eth_call", [{ to, data }, block]);
const decimalsOf = async (chain, token) => Number(BigInt(await call(chain, token, "0x313ce567", "latest")));
const word = (address) => address.slice(2).toLowerCase().padStart(64, "0");

const checks = {
  async gas(e, q, b, wrong) {
    if (e.chain_id === null) return void (b.gas_price_gwei === null || wrong.push(`a gas price (${b.gas_price_gwei}) for a chain that is not covered`));
    eq(wrong, "chain_id", b.chain_id, e.chain_id);
    if (!(typeof b.gas_price_gwei === "number" && b.gas_price_gwei > 0)) return void wrong.push(`gas_price_gwei ${b.gas_price_gwei}`);
    // Gas moves block by block: a third provider's figure now should be of the same order.
    const now = Number(BigInt(await rpc(e.chain_id, "eth_gasPrice"))) / 1e9;
    if (!(b.gas_price_gwei <= now * 3 && b.gas_price_gwei >= now / 3)) wrong.push(`gas_price_gwei ${b.gas_price_gwei}, a third provider gives ${now}`);
    near(wrong, "transfer_fee_native", b.transfer_fee_native, (b.gas_price_gwei * 21000) / 1e9, 0.001);
    if (typeof b.answer !== "string" || !b.answer.includes("gwei")) wrong.push("no answer sentence with gwei");
  },
  async balance(e, q, b, wrong) {
    if (!e.known) return void (b.balance === null || wrong.push(`a balance (${b.balance}) where none can be known`));
    eq(wrong, "chain_id", b.chain_id, e.chain_id);
    if (!(typeof b.balance === "number" && typeof b.block_number === "number" && typeof b.address === "string")) return void wrong.push(`balance ${b.balance} at block ${b.block_number}`);
    if (q.address.startsWith("0x")) eq(wrong, "address", b.address.toLowerCase(), q.address.toLowerCase());
    let want;
    if (e.contract) {
      want = units(BigInt(await call(e.chain_id, e.contract, "0x70a08231" + word(b.address), hex(b.block_number))), await decimalsOf(e.chain_id, e.contract));
      eq(wrong, "token_contract", b.token_contract?.toLowerCase(), e.contract.toLowerCase());
    } else want = units(BigInt(await rpc(e.chain_id, "eth_getBalance", [b.address, hex(b.block_number)])), 18);
    near(wrong, "balance", b.balance, want, 1e-9);
  },
  async supply(e, q, b, wrong) {
    if (!e.known) return void (b.total_supply === null || wrong.push(`a supply (${b.total_supply}) where none can be known`));
    eq(wrong, "chain_id", b.chain_id, e.chain_id);
    eq(wrong, "contract", b.contract?.toLowerCase(), e.contract.toLowerCase());
    if (typeof b.symbol !== "string" || !b.symbol.toUpperCase().replace("₮", "T").startsWith(e.symbol)) wrong.push(`symbol ${b.symbol}, expected ${e.symbol}`);
    if (!(typeof b.total_supply === "number" && typeof b.block_number === "number")) return void wrong.push(`total_supply ${b.total_supply} at block ${b.block_number}`);
    const want = units(BigInt(await call(e.chain_id, e.contract, "0x18160ddd", hex(b.block_number))), await decimalsOf(e.chain_id, e.contract));
    near(wrong, "total_supply", b.total_supply, want, 1e-9);
  },
  async hashprice(e, q, b, wrong) {
    if (!e.mined) return void (b.hashprice_sats_per_ph_day === null || wrong.push(`a hashprice (${b.hashprice_sats_per_ph_day}) for a block not mined`));
    const esplora = "https://blockstream.info/api";
    // Where the question is put in words, the case says which block it means.
    const height = e.height ?? q.block_height;
    const hash = String((await request(`${esplora}/block-height/${height}`)).body);
    const block = (await request(`${esplora}/block/${hash}`)).body;
    const coinbase = (await request(`${esplora}/block/${hash}/txs/0`)).body[0];
    const reward = coinbase.vout.reduce((t, o) => t + o.value, 0);
    eq(wrong, "block_height", b.block_height, height);
    // Satoshis a day for 1 PH/s: the block's reward, 144 blocks a day, over the network's PH/s implied by the difficulty.
    near(wrong, "hashprice", b.hashprice_sats_per_ph_day, (reward * 144) / ((block.difficulty * 2 ** 32) / 600 / 1e15), 1e-6);
  },
};

const results = [];
for (const c of cases) {
  const url = `${base}${PATHS[name]}?${new URLSearchParams(Object.entries(c.ask).map(([k, v]) => [k, String(v)]))}`;
  const wrong = [];
  let status = 0, body = null;
  const started = Date.now();
  try {
    ({ status, body } = await request(url));
    if (status !== 200) wrong.push(`HTTP ${status}: ${JSON.stringify(body).slice(0, 160)}`);
    else await checks[name](c.expect, c.ask, body, wrong);
  } catch (error) {
    wrong.push(`check failed: ${error.message.slice(0, 160)}`);
  }
  results.push({ id: c.id, ask: c.ask, pass: wrong.length === 0, ...(wrong.length && { wrong }), status, ms: Date.now() - started });
  console.log(`${c.id} ${wrong.length ? "FAIL " + wrong.join("; ") : "pass"}`);
  await sleep(1500);
}
const passed = results.filter((r) => r.pass).length;
console.log(`${name}: ${passed} of ${results.length}`);
if (out) writeFileSync(out, JSON.stringify({ name, set, at: new Date().toISOString().slice(0, 19) + "Z", passed, of: results.length, results }, null, 1) + "\n");
