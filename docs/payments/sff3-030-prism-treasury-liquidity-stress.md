# SFF3-030 — PRISM Liquidity Stress Testing and Treasury Exposure Controls

**Owner:** `packages/payments/src/prism/treasury-exposure`  
**Capability:** `sunrey-prism-treasury-liquidity-stress`  
**Reference:** `SFF3-030`

Extends canonical PRISM, ATLAS reconciliation read models, Helios institutional treasury forecasting ports, and the simulation risk engine. This is an internal engineering risk framework. It does **not** represent regulatory liquidity coverage, guaranteed fiat backing, or redemption obligations for SunRey Coin or MoonRey Coin.

## Components

| Module | Responsibility |
|--------|----------------|
| `types.ts` | `TreasuryExposureState`, limits, stress artifacts, dashboard DTOs |
| `aggregation.ts` | Deduped corporate exposure aggregation |
| `metrics.ts` | Native executable liquidity coverage and fiat settlement coverage |
| `concentration.ts` | Provider and entity concentration slices |
| `limits.ts` | Hierarchical exposure limit registry evaluation |
| `pre-execution.ts` | Pre-execution exposure gate |
| `scenarios.ts` | Configurable stress scenario catalog (A–N) |
| `stress-engine.ts` | Scenario runs with obligation modeling |
| `reverse-stress.ts` | Limit-breach factor discovery |
| `helios-mitigations.ts` | Advisory Helios recommendations only |
| `risk-states.ts` / `risk-responses.ts` | Graduated operational states and lawful responses |
| `engine.ts` | `PrismTreasuryExposureEngine` orchestrator |
| `snapshots.ts` | Durable digest-linked snapshots |
| `evidence.ts` | Evidence Vault sealing helpers |
| `qualification.ts` | Integrated SFF3-019..030 readiness report |

## API

Simulation dashboard route: `GET /api/v1/prism/treasury-risk/dashboard` (see `services/api/src/prism-treasury-risk-routes.ts`).

## Acceptance

- `tests/sff3-030-prism-treasury-liquidity-stress.test.ts`
- `packages/payments/src/prism/treasury-exposure/treasury-exposure.test.ts`
- `tools/architectural-linter/src/sff3-030-constitution.test.ts`

Simulation only. Production and live regulated connectivity remain disabled.