# Osuwon Balance

Gives the balance of an address or ENS name on a named chain, in the chain's coin or a token, at a stated block.

- **Intent:** `WALLET_BALANCE_CHECK_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-balance.ace-won.workers.dev/balance`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/balance/

## Try it

```bash
curl -s "https://osuwon-balance.ace-won.workers.dev/balance?address=0x000000000000000000000000000000000000dEaD&chain=base&token=USDC"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "0x000000000000000000000000000000000000dEaD holds 26297.97114 USDC on Base at block 75533818. PublicNode and Pocket Network agree.",
  "balance": 26297.97114,
  "token_symbol": "USDC",
  "token_contract": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  "block_number": 75533818,
  "agree": true
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-balance.ace-won.workers.dev/balance?address=bob&chain=ethereum"
```

Answers `HTTP 200` with `balance: null` and why: not an address or `.eth` name, a name that does not resolve, a mistyped checksum, a chain not read, or a token symbol not on the list.

## What it adds to the Intent

Of the 38 miners the node listed on this Intent on 26 December 2026, 6 say in their description that they compare two sources (our word search of those descriptions; we did not call them). This one reads both at the same block, so the two figures can be compared to the last unit, and reads a token symbol only as one listed contract.

## Sources and licences

- [PublicNode](https://www.publicnode.com) public RPC endpoints (Allnodes Inc.), within their terms
- [Pocket Network](https://api.pocket.network) public RPC endpoints, no key
- ENS, read from its contracts on Ethereum

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Seven chains; no test networks.
- A token symbol is read for the listed tokens only; others by contract address.
- ENS names kept off chain are not resolved.
- Balances held for someone by staking or lending contracts are not included.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-balance/test/*.test.ts
```

3 of 3 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 20 of 20; new cases 12 of 12. Results: [evidence/b2](../../evidence/b2/)
- [Cases](../../tools/unseen-e/balance.json) and [the scorer](../../tools/unseen-e/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-balance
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
