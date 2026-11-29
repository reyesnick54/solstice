# SFF3-025 — PRISM Native Asset Fiat Off-Ramp

## Purpose

Eligible customers and institutions sell native **SunRey Coin** or **MoonRey Coin** through
authorized Exchange liquidity and may withdraw fiat proceeds through approved PRISM payment
rails. Sale authorization and withdrawal authorization are **separate**. There is **no**
guaranteed fixed-price SR/MR redemption.

## Ownership

| Component | Path |
|-----------|------|
| Off-ramp orchestration | `packages/payments/src/prism-native-off-ramp` |
| Exchange execution | `packages/sunrey-exchange` (Alpha sandbox / native clearing) |
| Custody reservations | `packages/sunrey-exchange/src/native-clearing` + chain locks |
| Fiat payout rails | `packages/payments/src/prism-universal-rail` |
| Settlement capsules / ATLAS reconciliation | `settlement.ts` + `packages/payments/src/atlas` |
| Consumer BFF | `services/api/src/consumer/prism-off-ramp-bff.ts` |
| Institutional contract | `api/prism-native-off-ramp-v1.openapi.yaml` |

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> QUOTED: indicative quote
  QUOTED --> AUTHORIZED: customer sale auth
  AUTHORIZED --> ASSET_RESERVED: custody lock
  ASSET_RESERVED --> ORDER_SUBMITTED: Exchange order
  ORDER_SUBMITTED --> PARTIALLY_FILLED
  PARTIALLY_FILLED --> FILLED
  FILLED --> FIAT_PROCEEDS_AVAILABLE
  FIAT_PROCEEDS_AVAILABLE --> RECONCILED
  ORDER_SUBMITTED --> CANCELLED: cancel remainder
  QUOTED --> EXPIRED
  ORDER_SUBMITTED --> EXCEPTION: safeguards
```

Withdrawal: `CREATED → QUOTED → AUTHORIZED → SUBMITTED → FINALIZED → RECONCILED`.

## Safeguards

- Insufficient liquidity, stale quotes, slippage caps, concurrent reservation rejection
- Beneficiary fingerprint verification; material change requires re-authorization
- Unsettled fiat blocks withdrawal quotes
- Provider `UNKNOWN` / outage paths hold or release USD reservations safely
- Direct customer stablecoin payout disabled by policy default

## Simulation scenarios

Scenarios A–I are exercised in:

- `packages/payments/src/prism-native-off-ramp/off-ramp.test.ts`
- `packages/sunrey-exchange/src/prism-off-ramp/off-ramp.integration.test.ts`
- `tests/sff3-025-prism-native-asset-fiat-off-ramp.test.ts`

## Constraints

- `ENVIRONMENT` remains `simulation`; no `LIVE_*` activation.
- Fiat proceeds credited only from **executed** fills and disclosed fees.
- Sold SR/MR are **not** protocol-burned by off-ramp processing.
- External stablecoins stay outside the native Exchange order book.

## Quick start

```ts
import { createAlphaOffRampExchangePort } from '@solstice/sunrey-exchange';
import { createNativeAssetOffRampRuntime } from '@solstice/payments/prism';

const runtime = createNativeAssetOffRampRuntime({
  ports: { exchange: createAlphaOffRampExchangePort() },
});
```

**Posture:** simulation only; no live bank, FX, or custody connectivity.