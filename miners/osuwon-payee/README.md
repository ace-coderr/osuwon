# Osuwon Payee

Says whether an address is the right destination for a named recipient, on a chain, for an asset.

- **Intent:** `PAYMENT_DESTINATION_VERIFY_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-payee.ace-won.workers.dev/verify`, GET, no key and no account

## Try it

```bash
curl -s "https://osuwon-payee.ace-won.workers.dev/verify?address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045&recipient=vitalik.eth&chain=ethereum"
```

It answers `verified: true`, `is_contract: false`: the address is what `vitalik.eth` resolves to, as read from two providers. With `address=0x000000000000000000000000000000000000dEaD` it answers `verified: false`.

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

`recipient` is an ENS name, an address or a listed token symbol. The answer is `verified: false` for the zero address, burn addresses, a token sent to a token contract, a mistyped checksum, or when only one provider answered.

## Sources

- [PublicNode](https://www.publicnode.com) and [Pocket Network](https://api.pocket.network) public RPC endpoints, no key
- [ENS](https://docs.ens.domains), read through its Universal Resolver on Ethereum

No language model. Nothing is written to Workers KV.

## Limits

- `verified: true` means the destination matches the recipient, not that the recipient is honest or expects the payment.
- A person's or company's name cannot be confirmed.
- ENS names: plain ASCII only; names needing an off-chain lookup are not covered.
- For a contract destination it is not proven that it can receive or return the asset.
- Seven chains; no test networks.

## Tests

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-payee/test/*.test.ts
```

The method, the answer fields and the reasoning are in [SPEC.md](SPEC.md). Shared code: [packages/core](../../packages/core) and [packages/chain](../../packages/chain). Our own code is [MIT](../../LICENSE).
