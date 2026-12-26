# Osuwon Reserve

Gives a tokenised asset's attested reserve, read on chain from its Chainlink proof-of-reserve feed, with the block and the feed's update time. An attestation is not an audit.

- **Intent:** `ASSET_RESERVE_ATTESTATION_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-reserve.ace-won.workers.dev/reserve`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/reserve/

## Try it

```bash
curl -s "https://osuwon-reserve.ace-won.workers.dev/reserve?asset=WBTC"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "The attested reserve for WBTC (Wrapped Bitcoin) is 117,499.2484 BTC, by its Chainlink proof-of-reserve feed at Ethereum block 26716686, last updated 2026-12-26T17:15:47Z. An attestation is not an audit. WBTC supply on Ethereum is 117,484.6229; the attested reserve is 100.01% of it. Supply on other chains is not counted, so this is not proof of full backing.",
  "attested_reserve": 117499248416,
  "attested_reserve_units": "117499.24841613",
  "unit": "BTC",
  "asset": "WBTC",
  "asset_name": "Wrapped Bitcoin",
  "issuer": "BitGo",
  "attested_from": "wallet addresses, across chains",
  "block": "26716686",
  "block_number": 26716686,
  "contract": "0xa81FE04086865e63E12dD3776978E49DEEa2ea4e",
  "round_id": "36893488147419104371",
  "updated_at": "2026-12-26T17:15:47Z",
  "age_hours": 2.5,
  "token_supply_ethereum": "117484.62297102",
  "source": "Chainlink proof-of-reserve feed 0xa81FE04086865e63E12dD3776978E49DEEa2ea4e on Ethereum",
  "agree": true,
  "attestation_not_audit": "An attestation is not an audit."
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-reserve.ace-won.workers.dev/reserve?asset=USDC"
```

Answers `HTTP 200` with `attested_reserve: null` and why: the asset has no feed on the list read here, none is named, or several could be meant.

## What it adds to the Intent

Several miners on this Intent read the WBTC reserve feed. This one reads 22 feeds, puts two public providers' answers side by side, names the block, gives the token's Ethereum supply without claiming it proves backing, and says an attestation is not an audit. We did not call the others.

## Sources and licences

- Chainlink proof-of-reserve feed contracts on Ethereum ([list](https://docs.chain.link/data-feeds/smartdata/addresses), [reading feeds off-chain](https://docs.chain.link/data-feeds/using-data-feeds)), public contract state
- PublicNode and Pocket Network public RPC endpoints

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- An attestation by the parties named, not an audit; nothing is checked against banks, vaults or wallets.
- Only assets with a feed on Chainlink's Ethereum list of 26 December 2026 get a figure.
- The supply shown is Ethereum's alone, so it does not prove the reserve covers every chain.
- A feed can be hours or days old; the answer gives the time.
- Public nodes keep only recent blocks for some reads.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-reserve/test/*.test.ts
```

5 of 5 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 6 of 20, in 14 of which the checking node did not answer and no figure was judged; the same cases run again with two more checking nodes 20 of 20; new cases 12 of 12. The check reads the feed again through a node the miner does not use: it shows the reading is right, not that the reserve exists. Results: [evidence/b3](../../evidence/b3.md)
- [Cases](../../tools/unseen-f/) and [the scorer](../../tools/unseen-f/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-reserve
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file to register with Telegraph
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all miners

All miners: [the repository](../../README.md).
