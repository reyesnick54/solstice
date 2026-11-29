# SFF3-028 — PRISM cross-rail settlement and verified funding finality

Simulation-only orchestration for coordinating bank, card, stablecoin, fiat accounting, custody, and native chain legs without collapsing finality semantics or granting ledger authority from provider acknowledgement alone.

## Canonical owner

`packages/payments/src/prism-cross-rail-settlement`

Extends:

- `packages/payments/src/prism-universal-rail` (rail registry and adapter port)
- `packages/payments/src/atlas/settlement-resilience` (exception patterns)
- `packages/sunrey-chain/src/atlas/settlement-certificate` (ASC leg bindings)
- `packages/events` (transactional outbox for cross-system orchestration)

Does **not** post journals, issue Execution Authority, activate live providers, or mint native supply.

## Core objects

| Object | Schema |
|--------|--------|
| `RailFinalityProfile` | `prism.rail-finality-profile.v1` |
| `FundingFinalityEvidence` | `prism.funding-finality-evidence.v1` |
| Cross-rail orchestration graph | `prism.cross-rail-orchestration.v1` |

Observed finality uses **eight** independent classifications (technical acceptance through accounting reconciliation). Provider ACK never implies unrestricted funds.

## Funding eligibility

Each `FinancialActionRequiringFunding` (balance display, spending, native purchase/delivery, irreversible withdrawal, merchant payout, institutional settlement) requires a deterministic minimum finality rank. Reversible funding blocks irreversible downstream legs when net exposure is uncovered.

## Operations

Internal operator console (simulation):

`GET /internal/v1/prism/cross-rail-settlement/dashboard`

Returns exposure dashboard: pending finality, provisional credits, reversal exposure, provider risk, reconciliation status.

## Simulation scenarios

Scenarios A–J are executed by `runPrismCrossRailScenarioSuite()` in acceptance tests. Chaos suite verifies idempotent orchestration restart (`runCrossRailChaosSuite()`).

## Posture

`PRISM_CROSS_RAIL_SETTLEMENT_POSTURE` and capability flags remain `simulation`; `ENVIRONMENT` and `LIVE_*` are unchanged.