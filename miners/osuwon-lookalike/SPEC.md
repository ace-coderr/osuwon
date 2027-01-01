# Specification: osuwon-lookalike

## Request

`GET` or `POST /poisoning`: `address` (required), `chain` (Ethereum when absent, and the answer says so), and `intended_address` or `wallet`.

## What counts as a look-alike

A different address that shares, with the genuine one, at least **3 characters at each end**, or at least **8 in all**, however split. Characters are counted after `0x`, ignoring capitals.

Why: wallets and explorers shorten an address to its two ends, so that is what an attacker copies. For an address picked at random, the chance of sharing 3 at each end is 1 in 16^6, about 1 in 16.8 million; against a wallet's 200 counterparties that is about 1 in 84,000. Sharing 8 or more in all, over the 9 ways to split them, is about 1 in 480 million. Sharing 2 at each end is 1 in 65,536, common enough to happen by accident among a few hundred counterparties, so it is not marked. An attacker needs about 16.8 million tries to make a 3+3 copy, which takes seconds, so a match at this level is cheap to plant and unlikely by chance.

## With `intended_address`

| Case | `poisoned` |
|---|---|
| Same address, any capitals | false (a wrong EIP-55 checksum is listed in `signals`) |
| Different address that meets the threshold | true |
| Any other different address | false, and `summary` says it is not the intended address and not to send |

## With `wallet` only

The wallet's newest 100 transactions and 100 token transfers are read from Routescan. A counterparty is **genuine** when the wallet sent it value, or received more than dust from it: at least 0.0001 of the chain's coin, 1 unit of a listed stablecoin, or any amount of another listed token. A token payment the wallet signed is also read from its transactions, so spam in the token list cannot hide it. Transfers of unlisted tokens are never believed: such a contract can report a transfer that did not happen.

`poisoned` is true when the address meets the threshold against a genuine counterparty or the wallet itself, or when it appears only as the receiver of zero-value transfers of a listed token made in the wallet's name. Where two look-alikes were both dealt with, the one seen first is the original; if the history is cut off, neither is cleared.

Routescan limits how often anonymous callers may ask, and Cloudflare's addresses are shared, so it often refuses (seen from the deployed Worker on 1 January 2027: most wallet searches were refused). Blockscout's public API answers a Worker with a browser challenge, so it is not a fallback. Then, and on the other five chains, the wallet's listed-token transfers in the last 9,000 blocks (Ethereum) or 1,900 blocks (other chains) are read from the chain itself. That can show a look-alike; it never clears an address: where nothing is found the answer is an error (503), not `false`.

## Answer

`poisoned`, `matched_address`, `signals`, `summary` (also `answer`), `address`, `intended_address`, `chain`, `chain_id`, `matching_start`, `matching_end`, `history_searched`, `sources`, `method`, `limits`, `generated_at`, `sha256`.

## Errors

`invalid_input` (400): a shortened or malformed address, neither `intended_address` nor `wallet`, or a chain not covered. `unavailable` (503): the history was needed and could not be read. `rate_limited` (429): over 40 requests a minute. Every error is `{"error": {"code", "message", "retryable"}}`.
