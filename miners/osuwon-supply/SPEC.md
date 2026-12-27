# osuwon-supply

Intent `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `token` | string, required | Token symbol or contract address, and its chain, e.g. USDC on Base. Ethereum when no chain is named. |

## Answer
`answer`, then the Intent's fields `total_supply`; and `total_supply_exact`, `symbol`, `name`, `decimals`, `chain`, `chain_id`, `contract`, `contract_note`, `proxy_implementation`, `block_number`, `agree`, `as_of`.

## Method
`totalSupply()` is read from both providers at the lower of their newest blocks and compared exactly; `decimals()`, `symbol()`, `name()` and the proxy slots are read from one, or the other if it fails or has not answered in 1.5 s. A request is given 1 s, then asked once more. Once one provider has answered the supply question, the other has 1.5 s, and past that the answer says only one answered. A symbol means the one listed contract on the chain named, Ethereum when none is named. A proxy is recognised by the EIP-1967 slot or OpenZeppelin's older one.

## Limits
40 requests a minute. 2 KB a request. No language model. Total supply, not circulating supply. One contract on one chain. A symbol is read for the listed tokens only; others by contract address. Other kinds of proxy are not detected.
