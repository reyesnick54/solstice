# SFF3-032 — PRISM International Payments and Stablecoin-Enabled FX Routing

Canonical owner: `packages/payments/src/prism-international-payments`.

Simulation only. No live corridor activation, bank connectivity, or native stablecoin ledger holdings.

Orchestration state is held in `InMemoryInternationalPaymentStore` only (not PostgreSQL). `authorizePayment` records a customer authorization reference; it does not verify Execution Authority. `markCompleted` does not post ledger journals or assert settlement finality. Regulated execution remains `CLIENT → API → Kernel → Execution Authority → payments service → Ledger`.

## Components

| Concern | Location |
| --- | --- |
| International corridor registry | `corridor-registry.ts` |
| Payment intent | `intent.ts` |
| Beneficiary verification bridge | `beneficiary-bridge.ts` |
| Route optimizer integration | `route-bridge.ts` |
| Multi-leg FX execution plan | `fx-plan.ts` |
| Deterministic pricing | `pricing.ts` |
| FX risk controls | `risk-controls.ts` |
| Compliance gating | `compliance.ts` |
| External stablecoin workflow | `stablecoin-bridge.ts` |
| ATLAS / Helios advisory | `helios-atlas.ts` |
| ESC / ASC binding | `settlement-integration.ts` |
| Orchestration | `orchestrator.ts` |
| Customer tracking | `tracking.ts` |
| Corridor simulator (USD, EUR, GBP, SAR) | `simulator.ts` |
| Performance attribution | `attribution.ts` |
| Scenarios A–J | `scenarios.ts` |

Extends `packages/payments/src/prism-route-optimizer`, `packages/payments/src/prism-external-stablecoin-settlement`, `packages/payments/src/prism-economic-settlement-capsule`, and ATLAS treasury ports. Helios recommendations are advisory only.

## Rules

- Routes are optimized only after corridor compliance and jurisdictional eligibility pass.
- Expected destination amounts are distinguished from contractually guaranteed amounts; guaranteed quotes are not fabricated.
- External stablecoin transport does not create native exchange or chain monetary state.
- Failover defers when external execution state is unknown.
- Duplicate provider notifications are idempotent.
- Beneficiary changes are blocked after customer authorization.

## Sandbox

See `docs/developers/prism-international-payments-sandbox.md`.