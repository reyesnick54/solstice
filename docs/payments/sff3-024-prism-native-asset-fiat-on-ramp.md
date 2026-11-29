# SFF3-024 — PRISM Native Asset Fiat On-Ramp

**Owner:** `packages/payments/src/prism-native-asset-onramp`  
**Posture:** simulation only (`ENVIRONMENT=simulation`, all `LIVE_*` flags remain false)

## Purpose

Eligible customers fund fiat SunRey accounts through approved PRISM rails, then purchase **SunRey Coin (SR)** or **MoonRey Coin (MR)** through the canonical Exchange execution path. Account funding never mints native cryptocurrency.

## Canonical boundaries

| Concern | Owner |
| --- | --- |
| Fiat ledger postings | `services/accounts`, `packages/ledger` (simulation ledger port in on-ramp) |
| Payment rails | `packages/payments/src/prism-universal-rail` |
| PRISM admission | `packages/payments/src/prism` |
| Exchange quotes / execution | `packages/sunrey-exchange` via bounded `OnRampExchangePort` |
| Custody delivery | `packages/custody` (invoked through purchase settlement lifecycle) |
| Economic Settlement Capsule | `packages/sff-shared-foundations` types |
| ATLAS certificates | `packages/sunrey-chain/src/atlas/reconciliation-mesh` |

## Lifecycle

**Funding:** `FUNDING_REQUESTED` → `FUNDING_INSTRUCTIONS_ISSUED` → `FUNDS_DETECTED` → `COMPLIANCE_PENDING` → `FUNDING_FINALITY_PENDING` → `FUNDING_VERIFIED` → `FIAT_CREDIT_AUTHORIZED` → `FIAT_CREDITED`.

**Purchase (user-facing):** `FUNDING_PENDING` → `FUNDS_AVAILABLE` → `QUOTE_AVAILABLE` → `AUTHORIZATION_PENDING` → `PURCHASE_AUTHORIZED` → `ORDER_SUBMITTED` → `PARTIALLY_FILLED` / `FILLED` → `SETTLEMENT_PENDING` → `COMPLETED`.

## Consumer API (simulation)

- `GET /api/v1/onramp/funding-options`
- `POST /api/v1/onramp/funding`
- `POST /api/v1/onramp/funding/{fundingId}/instructions`
- `POST /api/v1/onramp/funding/{fundingId}/confirm`
- `POST /api/v1/onramp/purchases`
- `POST /api/v1/onramp/purchases/{purchaseId}/quote`
- `POST /api/v1/onramp/purchases/{purchaseId}/confirm`
- `GET /api/v1/onramp/purchases/{purchaseId}`

## Simulation scenarios

Acceptance harness `runOnRampSimulationScenarios()` covers scenarios **A–I** defined in the SFF3-024 specification (USD→SR, EUR→MR, stablecoin funding, card reversal risk, expired quotes, partial fills, insufficient liquidity, prohibited BTC, funding replay).

## Must not

- Mint SR/MR on funding credit
- Deliver native assets against reversible funding without explicit risk acceptance
- Introduce a parallel pricing engine (use `OnRampExchangePort`; extend in SFF3-026 if needed)
- Activate live providers or flip `LIVE_*` flags