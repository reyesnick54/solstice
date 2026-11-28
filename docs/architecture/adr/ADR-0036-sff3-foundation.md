# ADR-0036 Sovereign Financial Fabric 3.0 foundation

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Affected subsystem:** SFF3 / SOVEREIGN_FINANCIAL_FABRIC  
**Depends on:** SFF3-001 audit, ADR-0031, ADR-0007, ADR-0010  
**Implementation status:** IMPLEMENTED (simulation foundations)

## Context

SFF3-001 confirmed canonical owners for ledger, kernel, payments, custody,
exchange, identity, and agent proposals. Prior work spread institutional,
settlement, and messaging concerns across packages without a single
technology-family contract.

## Decision

Establish **one integration package** and **three technology families**:

| Family | Charter |
| --- | --- |
| ATLAS | Institutional banking coordination |
| PRISM | Settlement and cross-rail orchestration |
| NEXUS | Encrypted economic intent and negotiation |

Canonical paths:

- `packages/sovereign-financial-fabric` — ports, correlation, lifecycle, gates
- Family exports: `@solstice/sovereign-financial-fabric/atlas|prism|nexus`

Competing top-level packages `packages/atlas`, `packages/prism`, and
`packages/nexus` are forbidden.

## Consequences

- Orchestration wires concrete adapters in services and canonical owners.
- The fabric package does not post journals or issue Execution Authority.
- Production remains disabled; see ADR-0037–0046 for boundary detail.