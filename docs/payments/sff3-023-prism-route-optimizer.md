# SFF3-023 — PRISM Intelligent Payment Route Optimization Engine

Canonical owner: `packages/payments/src/prism-route-optimizer`.

Simulation only. No live corridor pricing or provider connectivity.

## Components

| Concern | Location |
| --- | --- |
| Payment route graph | `graph.ts` |
| Deterministic eligibility | `eligibility.ts` |
| Multi-objective scoring | `objectives.ts`, `optimizer.ts` |
| Helios advisory port | `helios.ts` |
| Failover / reauthorization | `failover.ts` |
| Performance attribution | `attribution.ts` |
| Liquidity reservation port | `liquidity-reservation.ts` |
| ESCP binding | `escp-bridge.ts` |
| Sandbox API | `sandbox.ts` |
| USD→SAR simulation corridors | `graph.ts` (`createUsdSarSimulationGraph`) |

Helios research bridge (advisory only): `packages/platform/src/helios/prism-route-optimization`.

## Rules

- Ineligible routes are filtered before any optimization score is applied.
- Executable and indicative quotations are distinguished via `QUOTE_CLASSIFICATIONS`.
- Helios predictions are advisory and cannot override eligibility.
- Route failover never proceeds when external execution state is unknown.
- Material term changes require customer or institutional reauthorization (`failover.ts`).

## Sandbox

See `docs/developers/prism-route-optimizer-sandbox.md`.