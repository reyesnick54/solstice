# SFF3-020 — PRISM Universal Financial Rail Adapter

## Purpose

One canonical simulation framework connects SunRey to **fixture** banking, payment,
FX, remittance, card, and external stablecoin **settlement** providers without
listing external assets on SunRey Exchange.

## Ownership

| Component | Path |
|-----------|------|
| Registry and adapter port | `packages/payments/src/prism/universal-rail` |
| PRISM provider boundary (stablecoin) | `packages/payments/src/prism/boundary.ts` |
| ATLAS status / reconciliation | `packages/payments/src/atlas` |
| Provider runtime extension | `packages/sunrey-chain/src/provider-runtime` |
| Sovereign asset admission | `packages/sunrey-chain/src/closed-native-economy` |

## Architecture

```mermaid
flowchart LR
  Intent[Authorized instruction] --> Eligibility[Route eligibility + asset firewall]
  Eligibility --> Adapter[FinancialRailAdapter]
  Adapter --> ProviderSim[Simulated provider]
  ProviderSim --> Events[Durable provider events]
  Events --> Recon[ATLAS reconciliation mesh]
  Recon --> Ledger[Universal Ledger via existing gates]
```

Provider confirmation **does not** post journals or credit unrestricted balances.

## Rail classifications

`DOMESTIC_BANK_TRANSFER`, `INTERNATIONAL_BANK_TRANSFER`, `REAL_TIME_PAYMENT_NETWORK`,
`ACH_LIKE_PAYMENT_RAIL`, `SEPA_LIKE_PAYMENT_RAIL`, `CARD_FUNDING_PROVIDER`,
`REGULATED_REMITTANCE_PROVIDER`, `FX_SETTLEMENT_PROVIDER`,
`INSTITUTIONAL_TREASURY_TRANSFER`, `EXTERNAL_STABLECOIN_SETTLEMENT_PROVIDER`,
`MERCHANT_PAYOUT_PROVIDER`.

Capabilities are **qualified per provider record**, never inferred from class alone.

## Response classifications

`ACCEPTED`, `REJECTED`, `PENDING`, `REQUIRES_ACTION`, `FUNDING_PENDING`, `SUBMITTED`,
`PROVISIONALLY_SETTLED`, `FINALIZED`, `RETURNED`, `REFUNDED`, `UNKNOWN`, `UNAVAILABLE`.

Mapped to ATLAS ISO normalization via `responses.ts` (acceptance ≠ finality).

## Simulation scenarios

Scenarios A–I are exercised in:

- `packages/payments/src/prism/universal-rail/universal-rail.test.ts`
- `tests/sff3-020-prism-universal-financial-rail.test.ts`

## Constraints

- `ENVIRONMENT` remains `simulation`; no `LIVE_*` activation.
- Credentials are `SecretReference` only (`auth.ts`).
- Native SR/MR supply is unaffected (`ledgerAuthority: false` on finality evidence).
- Unsupported adapter operations return explicit `UNSUPPORTED_OPERATION`.

## Sandbox quick start

```ts
import { createPrismUniversalRailRuntime, adapterFor } from '@solstice/payments';

const runtime = createPrismUniversalRailRuntime();
const adapter = adapterFor(runtime, 'prism-sim-us-domestic-ach');
```

See `docs/developers/prism-universal-rail-sandbox.md` for full examples.