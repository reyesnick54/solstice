# SFF3-052 — NEXUS-Helios Autonomous Economic Negotiation Integration

**Owner:** `packages/platform/src/helios/nexus-autonomous-commerce`  
**Capability:** `sunrey-helios-nexus-autonomous-commerce`  
**NEXUS wiring:** `packages/sovereign-financial-fabric/src/nexus/helios-autonomous-commerce-integration`  
**Reference:** `SFF3-052`

Connects the Helios intelligence plane to governed NEXUS economic communications for qualified agents: discovery, assessment, bounded negotiation, capacity reservation requests, delivery evidence analysis, and settlement proposals. Human principals and canonical financial controls retain independent authority. Simulation only.

## Components

| Module | Responsibility |
|--------|----------------|
| `participant.ts` | `HeliosEconomicParticipantProfile` and permissioned message processing |
| `discovery.ts` | `EconomicOpportunityDiscoveryEngine` |
| `assessment.ts` | `EconomicOpportunityAssessment` |
| `planning.ts` | Mandate and objective consistency |
| `negotiation.ts` | Multi-attribute RFQ evaluation and bounded counteroffers |
| `mandates.ts` | Commercial mandate enforcement |
| `lifecycle.ts` | Durable `HeliosAutonomousCommerceTask` states |
| `orchestrator.ts` | Enterprise GPU procurement demonstration |
| `ports.ts` | ATLAS, PRISM, NEXUS, PEI, VER typed ports |
| `injection.ts` | External message prompt-injection defenses |
| `performance.ts` | Autonomous commerce attribution |
| `oversight.ts` | Principal oversight snapshots |
| `strategy-lab-bridge.ts` | Strategy Lab research capsules |

## API

| Route | Class | Purpose |
|-------|-------|---------|
| `GET /api/v1/helios/nexus-commerce/capabilities` | Consumer BFF | Capability posture |
| `GET /api/v1/helios/nexus-commerce/qualification/readiness` | Sensitive | Qualification report |
| `GET /api/v1/helios/nexus-commerce/qualification/e2e` | Sensitive | GPU procurement demonstration |
| `GET /api/v1/helios/nexus-commerce/qualification/adversarial` | Sensitive | Adversarial evidence |
| `GET /api/v1/helios/nexus-commerce/tasks/:taskId/oversight` | Sensitive | Oversight snapshot (sandbox fixture) |

## Acceptance

- `packages/platform/src/helios/nexus-autonomous-commerce/nexus-autonomous-commerce.test.ts`
- `tests/sff3-052-nexus-helios-autonomous-commerce.test.ts`
- `tools/architectural-linter/src/sff3-052-nexus-helios-autonomous-commerce.constitution.test.ts`

Helios never issues Execution Authority. Live financial execution remains disabled.