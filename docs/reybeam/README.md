# ReyBeam engineering documentation (Wave 5)

ReyBeam is SunRey's offline-first person-to-person messaging and deferred
money-transfer product. Engineering on `main` is **simulation only**: no live
radio, push, bank, or payment rail. Regulated capabilities remain
`LICENSE_REQUIRED` and inactive per ADR-0048.

## Documents

| Document | Audience | Contents |
| --- | --- | --- |
| [Engineering handbook](./ENGINEERING_HANDBOOK.md) | Engineers, SRE, compliance engineering | Purpose, domain model, API surface, events, dependencies, security and compliance assumptions, failure modes, recovery, tests, open questions |
| [Gateway and operations](./GATEWAY_AND_OPERATIONS.md) | Service owners | Thin transport boundary, integration with canonical owners, ops hardening |
| [Persistence](./PERSISTENCE.md) | Persistence / platform | PostgreSQL schema, durable ports, Evidence Vault binding |
| [Regulatory control matrix](./regulatory-control-matrix.md) | Compliance, legal liaison | Money-movement controls — all `RESEARCH_REQUIRED` or `LICENSE_REQUIRED` |
| [Definition of done](./DEFINITION_OF_DONE.md) | Release managers | Wave 5 documentation package checklist |
| [H6 coverage report](./H6_COVERAGE_REPORT.md) | Security, QA | H6.1–H6.9 test coverage and explicit gaps |
| [Research report](./REYBEAM_RESEARCH_REPORT.md) | Product / architecture | Wave 0 input (not legal advice) |
| [Threat model and abuse-case catalog](../threat-models/reybeam.md) | Security, auditors | STRIDE per trust boundary; control and test mapping |
| [Cryptographic assumptions (pre-audit)](../threat-models/reybeam-crypto-assumptions.md) | Security auditors | COSE profile, key lifecycle, replay windows, simulation limits |

## Pre-audit regulatory package

| Document | Audience | Contents |
| --- | --- | --- |
| [Pre-audit security checklist](../regulatory/REYBEAM_PRE_AUDIT_SECURITY_CHECKLIST.md) | Auditors, security | Control → test → evidence mapping |
| [Auditor handoff](../regulatory/REYBEAM_AUDITOR_HANDOFF.md) | External reviewers | Scope, simulated vs real, invariants, counsel items |

## Architecture decisions

- [ADR-0049 ReyBeam architecture](../architecture/adr/ADR-0049-reybeam-architecture.md)
- [ADR-0050 Signature and PQ profile](../architecture/adr/ADR-0050-reybeam-signature-pq-profile.md)
- [ADR-0051 Device custody and PQ/HSM provider (open)](../architecture/adr/ADR-0051-reybeam-device-custody-pq-hsm-provider.md)

## Canonical code owners

| Concern | Owner |
| --- | --- |
| Domain contracts and pure logic | [`packages/reybeam`](../../packages/reybeam/README.md) |
| Durable adapters | [`packages/persistence/src/reybeam`](../../packages/persistence/src/reybeam/) |
| Compliance, Execution Authority, ledger | `packages/kernel`, `packages/permissions`, `packages/ledger` via `services/accounts` |
| Evidence | `packages/evidence` |
| Live capability registry | `packages/config/src/live-capabilities.ts` |

No repository legal position is `CONFIRMED_BY_COUNSEL`.