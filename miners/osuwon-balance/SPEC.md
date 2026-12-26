# osuwon-balance

Intent `WALLET_BALANCE_CHECK_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `address` | string, required | A 0x address or a .eth name. |
| `chain` | string, required | Chain by name or number: ethereum, base, arbitrum, optimism, polygon, bsc or avalanche. |
| `token` | string, optional | Token symbol or contract address; left out for the chain's own coin. |

## Answer
`answer`, then the Intent's fields `address`, `chain`, `balance`, `token_symbol`, `as_of`; and `ens_name`, `chain_id`, `balance_exact`, `token_contract`, `token_note`, `block_number`, `agree`.

## Method
Both providers give their newest block; the lower one is used. `eth_getBalance`, or the token's `balanceOf`, is read from each at that block and compared exactly. ENS names are resolved through the registry and the name's resolver on Ethereum.

## Limits
40 requests a minute. 2 KB a request. No language model. Seven chains; no test networks. A token symbol is read for the listed tokens only; others by contract address. ENS names kept off chain are not resolved. Balances held for someone by staking or lending contracts are not included.
