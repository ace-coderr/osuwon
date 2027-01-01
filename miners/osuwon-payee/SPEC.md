# Specification: osuwon-payee

## Request

`GET` or `POST /verify`: `address` (destination address or ENS name, required), `recipient` (required), `chain` (Ethereum when absent, and the answer says so), `asset` (optional: the coin, a listed symbol, or a token contract).

## How the recipient is read

1. An address: compared with the destination.
2. A listed token (`USDC`, `the USDC contract`, `UNI token`): compared with that chain's listed contract. A protocol's name alone (`Aave`, `Uniswap`) is not read as its token.
3. An ENS name: lower-cased (ENS normalisation for ASCII), resolved through the Universal Resolver at one Ethereum block from both providers. When PublicNode or Pocket Network does not answer, a backup (Tenderly, Flashbots, Blast, dRPC, Ava Labs or BNB Chain) stands in and is named in `sources`. For another chain its own record is used, then its default EVM record, then its Ethereum address, which the answer says. Names that need an off-chain lookup are not followed. Names with non-ASCII characters are refused: they can look like Latin letters.
4. Anything else: `verified: false`, "could not be confirmed", which does not mean it is wrong.

## When `verified` is true

All of: the destination equals what the recipient was read as; every fact it rests on was read from both providers and they agree; the checksum, if written in capitals, is right; the destination is not the zero address, a reserved low-numbered address or a burn address; any asset given exists on the chain; a token is not being sent to its own or another token contract; and, where only an Ethereum address is known for a payment elsewhere, that address is not a contract on Ethereum.

## `is_contract`

From the code at the destination on the payment chain. An EIP-7702 delegated wallet (code `0xef0100` and an address) is not a contract, and the delegation is said. `null` when there is no destination address to read.

## Answer

`verified`, `is_contract`, `resolved_address`, `summary` (also `answer`), `destination_address`, `recipient`, `chain`, `chain_id`, `asset`, `asset_contract`, `reasons`, `warnings`, `block_number`, `name_block_number`, `sources`, `method`, `limits`, `generated_at`, `sha256`.

## Errors

`invalid_input` (400): a shortened or malformed address, or a chain not covered. `upstream_error` (502): neither provider answered, so nothing is concluded. `rate_limited` (429): over 40 requests a minute. Every error is `{"error": {"code", "message", "retryable"}}`.
