# Osuwon Lookalike

Says whether an address is a look-alike planted to be copied instead of the one you meant (address poisoning).

- **Intent:** `ADDRESS_POISONING_DETECTION_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-lookalike.ace-won.workers.dev/poisoning`, GET, no key and no account

## Try it

```bash
curl -s "https://osuwon-lookalike.ace-won.workers.dev/poisoning?address=0xD8DA6Bf200000000000000000000000000A96045&intended_address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045&chain=ethereum"
```

It answers `poisoned: true`: the two share the first 8 and last 6 characters and differ in between. The same address against itself answers `poisoned: false`.

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

Give `intended_address` (the address you meant) or `wallet` (whose history to search). With neither, or with a shortened or malformed address, the answer is an error and never `false`.

## Sources

- The verdict on two addresses is a comparison of characters; no outside source is involved.
- Wallet history, on Ethereum and Avalanche C-Chain: [Routescan](https://routescan.io)'s free explorer API, no key.

No language model. Nothing is written to Workers KV.

## Limits

- `poisoned: false` does not mean an address is safe to pay.
- Full history (the newest 100 transactions and 100 token transfers) is on Ethereum and Avalanche C-Chain only, and Routescan often refuses calls from Cloudflare ("too many requests": its limit is shared by everyone behind the same address). Then only recent listed-token transfers are searched (about 30 hours on Ethereum, less elsewhere), which can show a look-alike but never clear an address, so a wallet-only question often gets an error (503). Give `intended_address` for a certain answer.
- Blockscout's API answers automated callers with a browser challenge, so it is not used.
- A look-alike that imitates only the middle of an address is not marked.
- Shortened addresses cannot be judged.

## Tests

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-lookalike/test/*.test.ts
```

The method, the answer fields and the reasoning are in [SPEC.md](SPEC.md). Shared code: [packages/core](../../packages/core) and [packages/chain](../../packages/chain). Our own code is [MIT](../../LICENSE).
