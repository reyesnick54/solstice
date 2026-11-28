# SFF3-016 — ATLAS Helios Predictive Treasury and Liquidity Engine

**Owner:** `packages/platform/src/helios/institutional-treasury`  
**Capability:** `HELIOS_ATLAS_INSTITUTIONAL_TREASURY`  
**Authority:** Extends the canonical Helios intelligence plane and composes with ATLAS CLT/EGSE (`packages/treasury/src/atlas`) and the Compliance Kernel. Not a second treasury ledger, Execution Authority issuer, or autonomous funds mover.

Helios evaluates institutional liquidity, forecasts cash flows, optimizes funding routes, and issues **recommendations** only. Material movement remains behind `ActionIntent` → Compliance Kernel → Execution Authority.

Simulation only. Production and live regulated execution remain disabled.

## Components

| Module | Responsibility |
|--------|----------------|
| `state.ts` | Institutional treasury state from verified account fixtures |
| `forecast.ts` | Multi-horizon cash-flow forecasts vs deterministic baselines |
| `liquidity-demand.ts` | Obligation-driven liquidity demand estimates |
| `optimization.ts` | Constrained funding alternative scoring |
| `routes.ts` | Authenticated provider routes; stale/missing prices fail closed |
| `stress.ts` | Institution stress overlays |
| `recommendations.ts` | Explainable recommendation objects with uncertainty |
| `action-intent-bridge.ts` | `PROPOSE_TREASURY_REBALANCE` intent materialization (no submit) |
| `shadow.ts` | Paper/shadow evaluation of proposed actions |
| `monitoring.ts` | Model performance vs baselines |
| `dashboard.ts` | Explainable institutional panels |
| `audit.ts` | Accepted/rejected/expired recommendation audit log |
| `strategy-lab-bridge.ts` | Strategy Lab qualification hooks |
| `simulation.ts` | USD/EUR/GBP multi-provider acceptance fixture |
| `service.ts` | `HeliosInstitutionalTreasuryEngine` orchestrator |

## Acceptance

- `tests/sff3-016-atlas-helios-predictive-treasury.test.ts`