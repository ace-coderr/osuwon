# Security track notes (Season II Part 2)

> Research notes on **Telegraph's** contracts challenge. This is not a security policy for this repository.

Read on 2026-12-20 from [telegraph-contracts](https://github.com/telegraphprotocol/telegraph-contracts) at commit `67761a0`
(`AUDIT_GUIDE.md`, `SECURITY.md`, `deployments/sepolia.json`). Nothing was tested against the contracts.

## Prize and deadline

One **$150** award for the strongest independently verified finding. Deadline **1 January 2027, 23:59 UTC**.
Judged on severity, realistic impact, reproducibility and exploitability. Same root cause counts once; the first complete private report wins.

## Scope

| In scope | |
|---|---|
| Source | `contracts/evm/**` at release tag `season2-part2` (unchanged since commit `a1c5af2`) |
| Deployment | Sepolia diamond `0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b` and the facets in `deployments/sepolia.json` |

**Facets listed for Sepolia (20):** AdminImportFacet, DiamondLoupeFacet, AdminFacet, EntitlementFacet, ViewFacet, MinerRegistryFacet, IntentRegistryFacet, LedgerFacet, SettlementFacet, WebSocketFacet, TreasuryFacet, JobFacet, WalletFacet, ValidatorRegistryFacet, IntentCatalogFacet, PricingFacet, RevenueFacet, LedgerChallengeFacet, EscrowBondFacet, MinerLifecycleFacet. The libraries and interfaces they use are part of `contracts/evm/**`.

**Out of scope:** `contracts/script`, `contracts/tests`, `contracts/lib`; unused code under `contracts/evm` (`evm/test/`, `evm/examples/`, `Port.sol`, `PortToken.sol`, `Proxy.sol`, `ProxyDataBuilder.sol`, unlisted facets such as CrossChain, ERC20, Gas, Reward, Signer); the off-chain node, websites and third parties; anything that needs the owner or another privileged key; gas-only optimisations; known limits listed in `docs/ops/contracts.md`.

## Where testing is allowed

- Allowed: local `anvil`, a local Sepolia fork, read-only RPC calls.
- Not allowed: **any transaction to the live diamond**, or testing any Telegraph server, node or website.

## Reporting path

Private GitHub advisory only:
<https://github.com/telegraphprotocol/telegraph-contracts/security/advisories/new>

No email, no public Issue, no posting elsewhere before the maintainers reply. One vulnerability per report:
title; affected contract, function and line; impact (who loses what, attacker role); root cause; a Foundry PoC that runs with one command (block number if forked); severity reasoning; optional fix; and, for the prize, your Anjoman handle and a payout address.

## Feasibility

- Foundry (`forge`, `anvil`) is already installed on this machine. The guide's commands are verified by Telegraph on Linux with Foundry 1.10.1 and Solidity 0.8.30; not run here.
- The guide ships PoC, invariant, fork, symbolic and fuzz templates in `contracts/tests/audit-examples/`.
- The code carries comments referring to earlier audit fixes, so the easy bugs are likely gone. Start with money paths: LedgerFacet, SettlementFacet, LedgerChallengeFacet, EscrowBondFacet, WalletFacet, JobFacet, RevenueFacet.
- Estimate (a judgement, not a measurement): 3–5 focused days, with a real chance of finding nothing that qualifies.
