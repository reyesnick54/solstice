# SFF3-039 — NEXUS Economic Message Protocol

## Owner

`packages/sovereign-financial-fabric/src/nexus/economic-message-protocol`

## Purpose

Transform encrypted NEXUS communications into structured, machine-readable economic
interactions (offers, invoices, payment requests, contracts, capacity reservations,
information permissions, settlement evidence) without granting independent financial
authority.

## Authority boundaries

- Economic messages are **not** Execution Authority.
- Payment requests **do not** move customer funds.
- ActionIntent translation is **candidate-only** and requires explicit authorization for payments.
- PRISM Sovereign Asset Firewall rules apply to external cryptocurrency requests.
- Helios treats structured EMP fields as untrusted external input.

## Components

| Component | Module |
|-----------|--------|
| Message envelope & payloads | `types.ts`, `builder.ts` |
| Message type registry | `message-type-registry.ts` |
| Schema registry | `schema-registry.ts` |
| Validation engine | `validation-engine.ts` |
| Classification & lifecycle | `classification.ts`, `lifecycle.ts` |
| ActionIntent bridge | `action-intent-translation.ts` |
| Developer SDK | `sdk.ts` |
| Simulation scenarios | `scenarios.ts`, `fixtures.ts` |

## Tests

- `packages/sovereign-financial-fabric/src/nexus/economic-message-protocol/emp.test.ts`
- `tests/sff3-039-nexus-economic-message-protocol.test.ts`
- `tools/architectural-linter/src/sff3-039-constitution.test.ts`