# SFF3-027 — PRISM native asset custody and Exchange settlement integration

**Capability:** `sunrey-prism-native-custody-settlement`  
**Owner:** `packages/payments/src/prism-native-custody-settlement`  
**Posture:** simulation only — `ENVIRONMENT=simulation`, all `LIVE_*` flags remain `false`.

## Purpose

Integrates PRISM-native SunRey Coin and MoonRey Coin purchase and sale settlement with canonical custody, wallet, Exchange, Universal Ledger, and SunRey Chain infrastructure **without** competing custody services, duplicate balances, or unauthorized issuance.

## Authority map

Eight non-overlapping counting layers:

1. Native blockchain balances  
2. Custodial customer entitlements  
3. Custody-controlled on-chain assets  
4. Exchange order reservations  
5. Fiat customer balances  
6. Fiat settlement accounts  
7. Corporate treasury assets  
8. Market-maker inventory  

`detectDoubleCountViolations` fails closed when the same owner/asset is counted in forbidden layer pairs. Customer entitlements must not overlap treasury or market-maker inventory.

## `NativeAssetSettlementInstruction`

Canonical instruction schema `sunrey.prism.native-asset-settlement-instruction.v1` includes settlement, order, fill, and capsule references, buyer/seller identities, native quantity, fiat consideration, fee obligations, native and fiat reservations, custody authorization (qualified KMS/HSM boundary — **no** unrestricted private keys), policy and finality requirements, evidence refs, and settlement mode.

## Settlement modes

| Mode | Behavior |
|------|----------|
| `INTERNAL_CUSTODIAL_ENTITLEMENT` | Entitlement transfer under custodial authority; **does not** imply a new chain transaction |
| `NATIVE_ON_CHAIN_WALLET` | Verified chain transfer with finality |
| `CUSTODY_TO_WALLET_WITHDRAWAL` | Custody signing boundary + reservation + chain submission |
| `WALLET_TO_CUSTODY_DEPOSIT` | Verified chain tx only (rejects impersonated SR/MR) |
| `INSTITUTIONAL_CUSTODY` | Institutional vault settlement path |

## DvP coordination

When fiat and native settle under one authority, `PrismNativeDvpPort.atomicDeliveryVersusPayment` is used. Cross-authority legs use reservations plus ATLAS conditional settlement capsule commitments (`settlementCapsuleCommitmentId`).

## Recovery

`classifySettlementRecovery` covers fiat-complete/native-pending, reservation failure, chain timeout, unknown tx, worker crash, reconciliation mismatch, duplicate fill, and chain unavailability. `rehydratePrismNativeSettlementStore` supports restart-safe replay.

## ATLAS ASC

`bindAscReconciliationEvidence` links completed fills to ASC reconciliation evidence without posting ledger journals from PRISM.

## Consumer BFF

`mapPrismFillToConsumerBffView` exposes settlement status with `frontendAuthoritativeBalance: false`. Authoritative balances remain custody, chain, and ledger owners.

## Simulation scenarios

Acceptance tests in `tests/sff3-027-prism-native-custody-settlement.test.ts` exercise scenarios A–J from the engineering brief (purchase, sale, partial fill, oversell, shortfall, fake deposit, withdrawal controls, duplicate fill, authority double-count).