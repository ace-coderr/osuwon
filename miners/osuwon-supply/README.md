# Osuwon Supply

Gives a token's total supply in whole tokens, read from its contract at a stated block.

- **Intent:** `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-supply.ace-won.workers.dev/supply`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/supply/

## Try it

```bash
curl -s "https://osuwon-supply.ace-won.workers.dev/supply?token=USDC%20on%20Base"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "The total supply of USDC on Base is 4217362088.570047 tokens at block 75533828, for contract 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913. PublicNode and Pocket Network agree.",
  "total_supply": 4217362088.570047,
  "decimals": 6,
  "proxy_implementation": "0x2Ce6311ddAE708829bc0784C967b7d77D19FD779",
  "agree": true
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-supply.ace-won.workers.dev/supply?token=NOTATOKEN"
```

Answers `HTTP 200` with `total_supply: null`: no listed token is named, or the address is not a token contract.

## What it adds to the Intent

Of the 42 miners the node listed on this Intent on 26 December 2026, 5 say in their description that they compare two sources (our word search of those descriptions; we did not call them). This one also settles which contract a symbol means, gives the exact figure as text, and reports the implementation behind a proxy.

## Sources and licences

- [PublicNode](https://www.publicnode.com) public RPC endpoints (Allnodes Inc.), within their terms
- [Pocket Network](https://api.pocket.network) public RPC endpoints, no key

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Total supply, not circulating supply.
- One contract on one chain.
- A symbol is read for the listed tokens only; others by contract address.
- Other kinds of proxy are not detected.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-supply/test/*.test.ts
```

4 of 4 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 18 of 20 (in 2 of them no response from the miner reached the checker, so no answer was judged); the same cases run again 20 of 20; new cases 12 of 12. Results: [evidence/b2](../../evidence/b2/)
- [Cases](../../tools/unseen-e/supply.json) and [the scorer](../../tools/unseen-e/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-supply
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
