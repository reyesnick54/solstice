# SFF3-051 — ATLAS-Helios Institutional Financial Intelligence Integration

**Owner:** `packages/platform/src/helios/institutional-intelligence`  
**Capability:** `HELIOS_ATLAS_INSTITUTIONAL_FINANCIAL_INTELLIGENCE`  
**Authority:** Extends canonical Helios (`packages/platform/src/helios`) and composes with SFF3-016 institutional treasury, ATLAS, PRISM, and the ATLAS Agent Financial Firewall. Not a second Execution Authority, ledger, or autonomous funds mover.

Helios assembles verified institutional context, coordinates treasury and routing analytics, produces evidence-bound recommendations, and materializes candidate `ActionIntent` values for Kernel review only.

Simulation only. Production financial execution remains disabled.

## Components

| Module | Responsibility |
|--------|----------------|
| `integration-audit.ts` | Truth audit across Helios, ATLAS, PRISM, Kernel owners |
| `context.ts` | `InstitutionalIntelligenceContext` and verified context bundles |
| `access-gate.ts` | Tenant isolation, purpose binding, minimum disclosure |
| `orchestrator.ts` | `HeliosInstitutionalFinancialIntelligenceOrchestrator` |
| `evaluation-engine.ts` | Policy-hard constraint evaluation and ranking |
| `recommendations.ts` | `InstitutionalFinancialRecommendation` materialization |
| `multi-agent.ts` | Competing analytical recommendations |
| `anomaly-detection.ts` | Investigative anomaly signals (not misconduct proof) |
| `scenario-optimization.ts` | Treasury scenario comparisons |
| `model-risk.ts` | Model registry, drift, rollback governance |
| `firewall-bridge.ts` | Agent tool invocation firewall pre-check |
| `dashboard-contracts.ts` | Institutional intelligence dashboard schema |
| `evidence-retention.ts` | Material recommendation evidence sealing |
| `adversarial.ts` | Fail-closed adversarial scenario harness |

## Acceptance

- `tests/sff3-051-atlas-helios-institutional-intelligence.test.ts`
- `services/api/src/atlas-helios-institutional-intelligence-e2e.ts`