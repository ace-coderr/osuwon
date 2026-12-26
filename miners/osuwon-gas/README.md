# Osuwon Gas

Gives a chain's current gas price in gwei, read from two independent providers at once.

- **Intent:** `GAS_PRICE_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-gas.ace-won.workers.dev/gas`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/gas/

## Try it

```bash
curl -s "https://osuwon-gas.ace-won.workers.dev/gas?chain=base"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "The gas price on Base is 0.006 gwei (block 75533814, read 2026-12-26T14:58:58Z). PublicNode and Pocket Network agree.",
  "chain": "Base",
  "chain_id": 8453,
  "gas_price_gwei": 0.006,
  "base_fee_gwei": 0.005,
  "agree": true
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-gas.ace-won.workers.dev/gas?chain=solana"
```

Answers `HTTP 200` with `gas_price_gwei: null` and the list of chains it reads. When neither provider answers, it answers `HTTP 502`.

## What it adds to the Intent

Of the 45 miners the node listed on this Intent on 26 December 2026, 5 say in their description that they compare two sources (our word search of those descriptions; we did not call them). This one asks both on every request, shows both figures, and says when they are more than 25% apart or one is down.

## Sources and licences

- [PublicNode](https://www.publicnode.com) public RPC endpoints (Allnodes Inc.), within their terms
- [Pocket Network](https://api.pocket.network) public RPC endpoints, no key

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Ethereum, Base, Arbitrum One, OP Mainnet, Polygon, BNB Smart Chain and Avalanche C-Chain; no test networks.
- The price changes with every block.
- On Base, OP Mainnet and Arbitrum the cost of posting data to Ethereum is extra and not counted.
- No US dollar figure: `transfer_fee_usd` is always null.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-gas/test/*.test.ts
```

3 of 3 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 20 of 20; new cases 12 of 12. Results: [evidence/b2](../../evidence/b2/)
- [Cases](../../tools/unseen-e/gas.json) and [the scorer](../../tools/unseen-e/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-gas
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file to register with Telegraph
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all miners
- [packages/chain](../../packages/chain): chain names, the two providers and the token list, shared by the chain miners

All miners: [the repository](../../README.md).
