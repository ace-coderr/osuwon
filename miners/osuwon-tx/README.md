# Osuwon Transaction

Looks up a transaction by hash: confirmed, reverted, pending or not found, with its parties, block and value.

- **Intent:** `ONCHAIN_TX_LOOKUP_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-tx.ace-won.workers.dev/tx`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/tx/

## Try it

```bash
curl -s "https://osuwon-tx.ace-won.workers.dev/tx?tx_hash=0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060&chain=ethereum"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "The transaction of 0.000000000000031337 ETH from 0xA1E4… to 0x5DF9… was confirmed in block 46147 on Ethereum. PublicNode and Pocket Network agree. A block this old records no success flag; it is given as confirmed because it was included.",
  "tx_hash": "0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060",
  "status": "confirmed",
  "from": "0xA1E4…",
  "to": "0x5DF9…",
  "block_number": 46147,
  "value_eth": 3.1337e-14,
  "value_exact": "0.000000000000031337",
  "native_symbol": "ETH",
  "chain": "Ethereum",
  "chain_id": 1,
  "agree": true
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-tx.ace-won.workers.dev/tx?tx_hash=0x1234&chain=ethereum"
```

Answers `HTTP 200` with `status: null`: not a hash, or a chain not read. A well-formed hash neither provider knows answers `not_found`.

## What it adds to the Intent

Of the 42 miners the node listed on this Intent on 26 December 2026, 7 say in their description that they compare two sources (our word search of those descriptions; we did not call them). This one says which provider holds what when they differ, which happens with old receipts.

## Sources and licences

- [PublicNode](https://www.publicnode.com) public RPC endpoints (Allnodes Inc.), within their terms
- [Pocket Network](https://api.pocket.network) public RPC endpoints, no key

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Seven chains; no test networks.
- Confirmed is not a statement about finality.
- Token transfers inside a transaction are not listed.
- value_eth is in the chain's own coin.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-tx/test/*.test.ts
```

4 of 4 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 20 of 20; new cases 11 of 11. Results: [evidence/b2](../../evidence/b2/)
- [Cases](../../tools/unseen-e/tx.json) and [the scorer](../../tools/unseen-e/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-tx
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
