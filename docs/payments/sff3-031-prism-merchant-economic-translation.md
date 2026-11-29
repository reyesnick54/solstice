# SFF3-031 — PRISM Merchant Economic Translation Layer (METL)

Simulation-only merchant commerce orchestration that lets SunRey customers purchase real-world goods, services, and productive capacity through conventional merchant payment infrastructure **without** requiring merchants to accept SunRey Coin or MoonRey Coin directly.

## Canonical owner

`packages/payments/src/prism-merchant-economic-translation`

Composes with:

- PRISM Universal Financial Rail (SFF3-020)
- Economic Settlement Capsules and ATLAS conditional settlement (SFF3-022)
- External stablecoin settlement (SFF3-021) — stablecoins remain **outside** native Exchange state
- Route optimizer and native custody settlement (SFF3-023 / SFF3-027)
- Access V1 entitlement economics (token conversion contribution **zero**)

Does **not** post journals, issue Execution Authority, activate live providers, or modify Access entitlement transfer rules.

## Core objects

| Object | Schema |
|--------|--------|
| `MerchantRegistryEntry` | `prism.merchant-registry-entry.v1` |
| `MerchantEconomicOffer` | `prism.merchant-economic-offer.v1` |
| `MerchantPaymentIntent` | `prism.merchant-payment-intent.v1` |
| `MerchantFundingComposition` | `prism.merchant-funding-composition.v1` |
| `MerchantSettlementCertificate` | `prism.merchant-settlement-certificate.v1` |

Funding sources are independently accounted across customer fiat, Access entitlements, corporate treasury, and separately authorized SR/MR sale proceeds. Helios outputs are **advisory** (`mayAuthorizePurchase: false`).

## HTTP surfaces (simulation)

| Audience | Method | Path |
|----------|--------|------|
| Consumer BFF | `GET` | `/api/v1/prism/metl/offers` |
| Consumer BFF | `GET` | `/api/v1/prism/metl/helios/advisory` |
| Merchant / institutional | `GET` | `/api/v1/prism/metl/merchants` |
| Operations | `GET` | `/api/v1/prism/metl/monitoring` |
| Qualification | `GET` | `/api/v1/prism/metl/scenarios` |

## Simulation scenarios

Scenarios **A–J** are executed by `runPrismMetlScenarioSuite()` in package and acceptance tests.

## Posture

`PRISM_METL_CAPABILITY` remains `simulation`; `ENVIRONMENT` and `LIVE_*` are unchanged.