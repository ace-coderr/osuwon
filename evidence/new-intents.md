# Lookalike and Payee: checks around registration, 1 January 2027

Two Intents the node opened that day, `ADDRESS_POISONING_DETECTION_GENERAL` and `PAYMENT_DESTINATION_VERIFY_GENERAL`. At 21:43 UTC the node's list of 2,672 miners showed none on either, before it showed ours.

## Registrations

| Miner | Registration | Transaction on Sepolia | `miner.yaml` SHA-256 |
|---|---|---|---|
| osuwon-lookalike | 7992 | `0xe48be7bdfab78e54657b3168af68c8e073c84b3eb6c6a28b35cbdefac5bb84b1` | `a0f0d8b2be29c8e370d61ccedbf753847044a7db1c0ea0673537a9f26f2663bf` |
| osuwon-payee | 7993 | `0xe7933689bf28df0d0b706b3e2d90672dc1e5eccf60647d2be6752617357b7914` | `fab6ab1efcc23bebdb99b941823ed0e85cac4ee54e5e8fdf400cdb654b984d54` |

## Tests

Our own cases, drafted with AI by the same author as the code, so not an independent test: Lookalike 37 of 37, Payee 36 of 36.

## Live answers from the deployed miners

- Lookalike, `0xD8DA6Bf200000000000000000000000000A96045` against the intended `0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045`: `poisoned: true`. The intended address against itself: `false`.
- Payee, `0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045` for `vitalik.eth` on Ethereum: `verified: true`. The burn address `0x000000000000000000000000000000000000dEaD`: `false`.

## Found and not fixed

- A wallet-history question often gets an error (503). Wallet history comes from Routescan, on Ethereum and Avalanche only, and it often refuses calls from Cloudflare with "too many requests". Blockscout answers automated callers with a browser challenge. The fallback reads only recent transfers of listed tokens, so it can show a look-alike and can never clear an address.
- Payee cannot confirm a person's or company's name, an ENS name that needs an off-chain lookup or non-ASCII characters, or that a contract can receive the asset.
- The node had asked neither miner a graded question when they became active.
