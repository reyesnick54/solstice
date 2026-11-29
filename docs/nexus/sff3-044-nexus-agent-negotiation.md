# SFF3-044 — NEXUS Agent-to-Agent Economic Negotiation Engine

## Owner

`packages/sovereign-financial-fabric/src/nexus/agent-negotiation`

## Purpose

Enable qualified AI agents to discover authorized counterparties, collect structured
commercial quotations, negotiate within principal-approved mandates, and produce
explainable recommendations and signed commercial proposals — without granting agents
unrestricted financial authority or independent budget creation.

## Authority boundaries

- Negotiation messages are **not** Execution Authority and **do not** post journals.
- Confidential principal reservation prices are never auto-disclosed to counterparties.
- Helios may rank offers and suggest counteroffers; it cannot authorize financial execution.
- ATLAS Agent Financial Firewall evaluation is required before acceptance proposals escalate.
- Proof of Economic Intent binds firm offers and proposed acceptances; consumption remains governed.

## Components

| Component | Module |
|-----------|--------|
| Agent capability manifest | `manifest.ts` |
| Privacy-aware discovery | `discovery.ts` |
| Negotiation session | `session.ts` |
| EMP-bound negotiation messages | `messages.ts` |
| Quote verification | `quotes.ts` |
| Offer evaluation | `evaluation.ts` |
| Strategy interfaces | `strategies.ts` |
| Boundaries & commitment phases | `boundaries.ts` |
| ATLAS integration port | `firewall.ts` |
| PEI bridge | `pei-bridge.ts` |
| Helios strategy layer | `helios-strategy.ts` |
| Resource budgets | `resources.ts` |
| Termination & revocation | `termination.ts` |
| Conflict-of-interest disclosures | `conflict.ts` |
| Metrics & audit replay | `metrics.ts`, `audit.ts` |
| Prompt-injection hardening | `injection.ts` |
| GPU procurement simulation | `engine.ts`, `fixtures.ts` |
| Adversarial suite | `adversarial.ts` |
| Developer SDK | `sdk.ts` |

## Tests

- `packages/sovereign-financial-fabric/src/nexus/agent-negotiation/agent-negotiation.test.ts`
- `tests/sff3-044-nexus-agent-negotiation.test.ts`
- `tools/architectural-linter/src/sff3-044-nexus-agent-negotiation.constitution.test.ts`