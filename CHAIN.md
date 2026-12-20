# Chain facts — checked 2026-12-20

Network: Ethereum Sepolia (chain id 11155111). Testnet only.

| Item | Value |
|---|---|
| Diamond (current) | `0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b` (deployed at block 12151179) |
| Diamond (retired) | `0x3624EB012B5E998BB57B6bE6C9Cfc9c4bc5eb99b` |
| Bond token | Test USDC `0xcc194e1a843B658526D0D5C431f670028582Ae17` (6 decimals, anyone can mint) |
| MACHINA token | Not set on this Diamond (`machinaToken()` returns the zero address) |
| Treasury | `0xC0A3FB6d3F1f4B54617d29ffbdA4663Af5F96e2e` |

Source: https://anjoman.ai/docs/protocol/addresses-and-params (page dated 2026-12-05). It says the old Diamond was replaced on 17 November 2026 and no node watches it.

## Bonds (test USDC)

| Bond | Amount | On-chain call |
|---|---|---|
| Miner, first intent | $1.00 | `minerBondParams()` → 1000000, 100000, 70000, 9, 172800 |
| Miner, each further intent up to 9 | $0.10 | same |
| Miner, each intent after that | $0.07 | same |
| Miner bond withdrawal delay | 2 days | same |
| Evaluator adapter | $0.10 | `entityBonds()` → 100000, 1000000, 100000, 1000000 |
| Contributor (as `entityBonds()` reports it) | $1.00 | same |
| Intent proposal | $1.00 | `intentProposalParams()` → 1000000, 0 |
| Job base price (not a bond) | $1.00 | `getJobBasePrice()` → 1000000 |

## Verified on chain

Read-only `eth_call` through `https://ethereum-sepolia-rpc.publicnode.com` at block 12376532 (2026-12-20T13:36:50Z):

- `usdcToken()`, `machinaToken()`, `getTreasury()` match the docs.
- The bond calls above returned the values shown.
- Both the current and the retired address still have contract code, so "has code" does not tell them apart. Use `0x72a70e…a08b`.

The MCP package 2.4.3 also defaults to `0x72a70e…a08b`.

## Endpoints checked live with no API key (2026-12-20T13:35Z)

| Endpoint | Result |
|---|---|
| `https://hts.usitc.gov/reststop/search?keyword=8471.30.01` | 200, JSON, 1.7 s. `8471.30.01.00`, general "Free", other "35%" |
| `https://hts.usitc.gov/reststop/releaseList` | 200, JSON, 0.6 s. Current: 2026 HTS Revision 24 |
| `https://www.trade-tariff.service.gov.uk/api/v2/commodities/8471300000` | 200, JSON, 3.0 s. Third country duty 0.00% (ERGA OMNES) |
| `https://api.frankfurter.app/latest?from=USD&to=EUR` | 200, 2.4 s. 0.93423 dated 2026-12-18 |
| `https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR` | 200, 0.7 s. Same value |
| `https://www.imf.org/external/datamapper/api/v1/PCPIPCH/NGA` | 200, JSON, 1.5 s. 2025: 23.0, 2026: 15.6. No flag marks which years are projections |

## Name check: "osuwon"

| Place | Result |
|---|---|
| GitHub repositories | `ace-coderr/osuwon` (empty, created 2026-12-20, description matches this project) and `Kenny0bi/osuwon` (unrelated genetics study) |
| GitHub users/orgs | No `osuwon` account; one unrelated `osuwondalohfamily` |
| npm | No package named `osuwon`, no search hits |
| PyPI | No package named `osuwon` |
| Anjoman miner listings (2,390 entries) and adapter registry | No match |

Clash verdict: one unrelated repository under another owner. Nothing in agents, miners or packages.

## Free-tier limits

| Service | Current free limits | Source |
|---|---|---|
| Cloudflare Workers Free | 100,000 requests/day; **10 ms CPU per request**; 128 MB memory; 50 subrequests per request; 100 Workers; 64 MiB Worker size | https://developers.cloudflare.com/workers/platform/limits/ |
| Hugging Face CPU Basic Space | 2 vCPU, 16 GB RAM, 50 GB non-persistent disk; sleeps after 48 h unused, a visit restarts it. **Creating a Gradio or Docker Space now needs a paid plan** (PRO); free accounts can create Static Spaces and up to 2 ZeroGPU Gradio Spaces | https://huggingface.co/docs/hub/spaces-overview , https://huggingface.co/docs/hub/spaces-gpus |
| GitHub Actions | Standard runners free in public repos. Private repos on GitHub Free: $12 of included compute, 500 MB artifacts, 10 GB cache. 6 h per job, 20 concurrent jobs | https://docs.github.com/en/billing/concepts/product-billing/github-actions , https://docs.github.com/en/actions/reference/limits |
| Kaggle GPU | 30 h/week (sometimes more); P100 or 2×T4; 12 h per session; 60 min idle timeout when interactive | https://www.kaggle.com/docs/efficient-gpu-usage , https://www.kaggle.com/docs/notebooks |
