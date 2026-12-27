# Miner rewards claimed, 27 December 2026

**This is test money:** test USDC on the Sepolia testnet, which anyone can mint. It has no real value.

| Miner | Registration | Claimed | Time (UTC) | Block | Transaction |
|---|---|---|---|---|---|
| osuwon-extract | 6716 | 0.008 | 08:35:24 | 12422090 | [`0xe7f899f9…907c3b`](https://sepolia.etherscan.io/tx/0xe7f899f90b9909fd1219cb5a84ab93248eb21e146e28c40d76e556c78c907c3b) |
| osuwon-url | 6720 | 0.008 | 08:35:48 | 12422092 | [`0xf68279e9…11f59d`](https://sepolia.etherscan.io/tx/0xf68279e9e416a3c198f6bcace9ff92cf78aa52aa0b7e8f83d9efff7f8211f59d) |
| osuwon-threat | 6719 | 0.008 | 08:36:48 | 12422097 | [`0x454fadc1…176bea`](https://sepolia.etherscan.io/tx/0x454fadc194e4c1a1cda51038926b1ed110be9c87a4aac05549e1940255176bea) |

Each transaction was read from Sepolia on 27 December. All three succeeded. In each, the Telegraph contract
(`0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b`) sent 8,000 units, which is 0.008, of test USDC
(`0xcc194e1a843B658526D0D5C431f670028582Ae17`) to our owner wallet (`0x935b7f61b78879da6cd957eaf621fec1922c431e`), and the
contract's event names the registration.

The page the rewards were claimed from showed $0.02 earned and $0.008 paid.

**This is not evidence of outside use.** We cannot tell which calls the money came from, and our own paid test calls may be the
source: we made three to each of these miners through Telegraph on 22 and 23 December ([record](../MCP_EVIDENCE.md)).
