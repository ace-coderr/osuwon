# osuwon-tx

Intent `ONCHAIN_TX_LOOKUP_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `tx_hash` | string, required | 0x and 64 hexadecimal characters. |
| `chain` | string, required | Chain by name or number: ethereum, base, arbitrum, optimism, polygon, bsc or avalanche. |

## Answer
`answer`, then the Intent's fields `status`, `tx_hash`, `from`, `to`, `block_number`, `value_eth`; and `value_exact`, `native_symbol`, `chain`, `chain_id`, `agree`.

## Method
The hash is taken from the words given, with or without its 0x. `eth_getTransactionByHash` and `eth_getTransactionReceipt` from both providers, each asked once more if it says there is none. A receipt of up to 2 MB is read. A receipt one provider no longer serves is taken from the other, and the answer says so. A transaction in no block is pending; one with no receipt anywhere gets no status.

## Limits
40 requests a minute. 2 KB a request. No language model. Seven chains; no test networks. Confirmed is not a statement about finality. Token transfers inside a transaction are not listed. value_eth is in the chain's own coin.
