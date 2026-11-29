# SFF3-021 — PRISM External Stablecoin Settlement Provider Framework

## Purpose

Governed **external stablecoin settlement** allows SunRey to use regulated stablecoin **funding rails**
while keeping stablecoins outside native Exchange listings, SunRey wallets, and SR/MR monetary supply.

Stablecoins are settlement instruments. Fiat eligibility requires **provider-authenticated evidence**,
compliance controls, external finality, and fiat conversion confirmation. A raw on-chain observation alone
does not credit customer fiat.

## Ownership

| Component | Path |
|-----------|------|
| External stablecoin settlement framework | `packages/payments/src/prism-external-stablecoin-settlement` |
| Universal financial rail port | `packages/payments/src/prism-universal-rail` |
| PRISM sovereign asset firewall / funding admission | `packages/payments/src/prism` |
| ATLAS evidence bridge | `packages/payments/src/prism-external-stablecoin-settlement/atlas-bridge.ts` |

## Architecture

```mermaid
flowchart LR
  Obs[Chain observation] --> Coord[ExternalFundingCoordinator]
  Coord --> FW[Sovereign Asset Firewall]
  Coord --> Comp[Sanctions / TM / SOF / Travel Rule]
  Coord --> Adapter[ExternalStablecoinSettlementAdapter]
  Adapter --> WH[Authenticated webhooks]
  WH --> Events[Durable provider events]
  Coord --> Admit[External funding admission]
  Admit --> Fiat[Eligible fiat funding only]
  Fiat --> Atlas[ATLAS evidence]
  Fiat --> Ledger[Universal Ledger via Execution Authority gates]
```

## Lifecycle

`CREATED` → `AWAITING_FUNDING` → `EXTERNAL_FUNDS_DETECTED` → `COMPLIANCE_PENDING` →
`EXTERNAL_FINALITY_PENDING` → `EXTERNAL_FINALITY_VERIFIED` → `FIAT_CONVERSION_PENDING` →
`FIAT_SETTLEMENT_CONFIRMED` → `LEDGER_POSTING_AUTHORIZED` → `CREDITED` → `RECONCILED`

Exception paths: `REJECTED`, `EXCEPTION`, `REFUND_PENDING`, `REFUNDED`.

## Settlement instrument configuration

Instruments are identified by **issuer + network + contract + provider**, never by ticker alone.
Configuration includes issuer risk, redemption, operational limits, finality requirements, and activation state.

## Provider profiles

Evaluation profiles exist for **Circle**, **Bridge**, and **BVNK** (`provider-profiles.ts`).
They do not claim certification or expose invented production API endpoints. Live connectivity remains disabled.

## Simulation scenarios

The `StablecoinSettlementProviderSimulator` exercises:

- USD and EUR stablecoin funding with fiat conversion
- Delayed settlement and external transaction failure
- Depeg and provider insolvency restrictions
- Wrong contract rejection
- Duplicate provider notifications
- Disputed / reversible states

Tests: `external-stablecoin.test.ts`, `tests/sff3-021-prism-external-stablecoin-settlement.test.ts`.

## Perimeter

External stablecoins must not become native wallet assets, Exchange listings, wrapped chain tokens,
SR/MR mint inputs, unauthorized collateral, or a competing ledger (`perimeter.ts`).

## Constraints

- `ENVIRONMENT` remains `simulation`; no `LIVE_*` activation.
- Provider secrets remain `SecretReference` only (inherited from universal rail auth).
- `ledgerAuthority: false` on provider finality evidence.
- Financial effects reconcile through ATLAS and post only with valid Execution Authority outside this package.