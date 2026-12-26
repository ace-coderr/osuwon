# osuwon-gas

Intent `GAS_PRICE_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `chain` | string, required | Chain by name or number: ethereum, base, arbitrum, optimism, polygon, bsc or avalanche. |

## Answer
`answer`, then the Intent's fields `chain`, `gas_price_gwei`, `transfer_fee_usd`, `as_of`; and `chain_id`, `base_fee_gwei`, `block_number`, `transfer_fee_native`, `native_symbol`, `providers`, `agree`.

## Method
`eth_gasPrice` and the latest block's `baseFeePerGas` from each provider. The first provider's figure is given; the second's when the first gives none. They agree when within 25% of each other. A figure both gave is kept in memory for 10 seconds. A chain may be named, or numbered in decimal, hexadecimal or as eip155:N; Arbitrum Nova, Polygon zkEVM, Ethereum Classic and test networks are refused.

## Limits
60 requests a minute. 2 KB a request. No language model. Ethereum, Base, Arbitrum One, OP Mainnet, Polygon, BNB Smart Chain and Avalanche C-Chain; no test networks. The price changes with every block. On Base, OP Mainnet and Arbitrum the cost of posting data to Ethereum is extra and not counted. No US dollar figure: `transfer_fee_usd` is always null.
