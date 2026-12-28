# Miner rewards claimed, 27 December 2026

All of this is **test USDC** on Sepolia. It is not real money.

We made 15 claims that day: 12 at 17:45 to 17:51 UTC for **1.477446 test USDC, 1.42356 of it for
Footing**, and 3 in the morning for 0.024. Together 1.501446.

## The 12 claims of the evening

| Miner | Registration | Test USDC | Block | UTC | Transaction | Paid calls to it: ours, outside |
|---|---|---|---|---|---|---|
| Footing | 7039 | 1.42356 | 12424649 | 17:45:00 | [0x69be7320…](https://sepolia.etherscan.io/tx/0x69be73206f75545a2b4d3d9046c26db070ccdd7308570813e331ff2bdc7e6a40) | 1, 391 |
| Extract | 6716 | 0.007646 | 12424652 | 17:45:36 | [0x9dae61e1…](https://sepolia.etherscan.io/tx/0x9dae61e1b4eead1dbfbb7c4f532d4d54e39d470392c953b1bae36f3b222fca5b) | 3, 1 |
| Almanac | 7089 | 0.004 | 12424654 | 17:46:00 | [0xe9375ec1…](https://sepolia.etherscan.io/tx/0xe9375ec13a52da521feeaa4fc5c2fefea5949135aa0487b61eb6d579e370154e) | 1, 0 |
| URL | 6720 | 0.008 | 12424656 | 17:46:24 | [0x3c26965d…](https://sepolia.etherscan.io/tx/0x3c26965df270026080b4179b7c8e8f74049291ee17b9d462beb848a12d717dac) | 3, 1 |
| Cert | 6896 | 0.004 | 12424659 | 17:47:00 | [0xf56cf760…](https://sepolia.etherscan.io/tx/0xf56cf760fcfcfc5eea33864078510817c6336db0afe092ccd52c2a744c6712ed) | 1, 0 |
| Krona | 6897 | 0.004 | 12424662 | 17:47:36 | [0x07e4ab17…](https://sepolia.etherscan.io/tx/0x07e4ab171397797a3e0c3129b1f64f9b9f705518e018ab87d451d92035306997) | 1, 0 |
| Storm | 7277 | 0.00356 | 12424666 | 17:48:24 | [0xee39684d…](https://sepolia.etherscan.io/tx/0xee39684d67bcb4c2289a4897266d848c8fe1b27c00450033842f69552f417b04) | 1, 0 |
| Threat | 6719 | 0.008 | 12424668 | 17:48:48 | [0x0e29e627…](https://sepolia.etherscan.io/tx/0x0e29e6277e8dc8ea90b243dfd1420e042fd7e29f33978a49819df90baa7d3a5a) | 3, 1 |
| Citation | 7118 | 0.004 | 12424671 | 17:49:24 | [0xd37dd2fe…](https://sepolia.etherscan.io/tx/0xd37dd2fead2a55114ae46aaa070672dff9558acf83898cdc4fcacfb654d9e158) | 1, 0 |
| Balance | 7281 | 0.00356 | 12424674 | 17:50:00 | [0x4db19c9f…](https://sepolia.etherscan.io/tx/0x4db19c9f7f821e07f844814ba6ba7e03c743ca685de6d67c53e674abaf35853b) | 1, 0 |
| Supply | 7282 | 0.00356 | 12424677 | 17:50:36 | [0x5e704170…](https://sepolia.etherscan.io/tx/0x5e704170d54f093abe8bc70ecd9f400e974a2396c3e8daea14c4b65d2b5aaccb) | 1, 0 |
| Mailguard | 7090 | 0.00356 | 12424679 | 17:51:00 | [0x32adf5f2…](https://sepolia.etherscan.io/tx/0x32adf5f2b9ceeeb3601445a0efdbc1a2236287c4a1f87728024721e45500f903) | 1, 0 |

## The 3 claims of the morning

| Miner | Registration | Test USDC | Block | UTC | Transaction | Paid calls to it: ours, outside |
|---|---|---|---|---|---|---|
| Extract | 6716 | 0.008 | 12422090 | 08:35:24 | [0xe7f899f9…](https://sepolia.etherscan.io/tx/0xe7f899f90b9909fd1219cb5a84ab93248eb21e146e28c40d76e556c78c907c3b) | 3, 1 |
| URL | 6720 | 0.008 | 12422092 | 08:35:48 | [0xf68279e9…](https://sepolia.etherscan.io/tx/0xf68279e9e416a3c198f6bcace9ff92cf78aa52aa0b7e8f83d9efff7f8211f59d) | 3, 1 |
| Threat | 6719 | 0.008 | 12422097 | 08:36:48 | [0x454fadc1…](https://sepolia.etherscan.io/tx/0x454fadc194e4c1a1cda51038926b1ed110be9c87a4aac05549e1940255176bea) | 3, 1 |

The page these three were claimed from showed $0.02 earned and $0.008 paid.

## What we read on Sepolia

Every transaction succeeded. In each, the Telegraph contract (`0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b`) sent test USDC
(`0xcc194e1a843B658526D0D5C431f670028582Ae17`) to our owner wallet, `0x935b7f61b78879da6cd957eaf621fec1922c431e`, and its
event names the registration.

## Where it comes from, and what it does not show

The paid calls behind these claims are counted from the node's blocks in [paid-usage.md](paid-usage.md) (epochs 237 to
290; the last column above).

- **Most of Footing's paid calls came from one user**, AdversarialEval: 374 of the 391 outside calls to epoch 290, and 435 of
  455 (96%) when [counted again](paid-usage.md) to epoch 292.
- For Almanac, Balance, Cert, Citation, Krona, Mailguard, Storm and Supply, the only paid call in those blocks is our own.
- A claim is not by itself evidence of outside use.
