# Osuwon Hashprice

Gives Bitcoin's hashprice at a block height, in satoshis per PH/s per day, by one published formula.

- **Intent:** `MINING_HASHPRICE_VERIFY_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-hashprice.ace-won.workers.dev/hashprice`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/hashprice/

## Try it

```bash
curl -s "https://osuwon-hashprice.ace-won.workers.dev/hashprice?block_height=880000"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "Bitcoin's hashprice at block 880000 was 57248.8780748 satoshis per PH/s per day (block reward 314330352 sats, difficulty 110451907375000). mempool.space and Blockstream agree.",
  "hashprice_sats_per_ph_day": 57248.8780748,
  "reward_sats": 314330352,
  "fees_sats": 1830352,
  "hashprice_sats_subsidy_only": 56915.5166993,
  "agree": true
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-hashprice.ace-won.workers.dev/hashprice?block_height=99999999"
```

Answers `HTTP 200` with `hashprice_sats_per_ph_day: null`: the block has not been mined, and the newest block is named.

## What it adds to the Intent

Of the 44 miners the node listed on this Intent on 26 December 2026, 4 say in their description that they compare two sources (our word search of those descriptions; we did not call them). This one publishes its formula in every answer, reads the reward two different ways, and gives the figure without fees beside it.

## Sources and licences

- [mempool.space](https://mempool.space) API: difficulty and reward of the block
- [Blockstream Explorer](https://blockstream.info) API: difficulty, and the coinbase transaction's outputs

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- One block's fees, which vary a great deal; sites that average over a day give other figures.
- Expected earning at that difficulty, not what a miner was paid.
- No US dollar figure.
- No independent published hashprice per block was found to compare with; the checks recompute it from Blockstream's figures.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-hashprice/test/*.test.ts
```

4 of 4 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 0 of 20 (in 20 of them no response from the miner reached the checker, so no answer was judged); the same cases run again 20 of 20; new cases 10 of 10. Results: [evidence/b2](../../evidence/b2/)
- [Cases](../../tools/unseen-e/hashprice.json) and [the scorer](../../tools/unseen-e/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-hashprice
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
