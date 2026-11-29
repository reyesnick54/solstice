# SFF3-022 — PRISM Economic Settlement Capsule (ESC)

Simulation-only protocol owner: `packages/payments/src/prism-economic-settlement-capsule`.

The Economic Settlement Capsule binds an entire conversion and settlement workflow to its original economic intent, authorized principal, executable terms, liquidity reservations, compliance evidence, and settlement dependencies. Capsules are signed, versioned, and time-limited. A valid capsule is **not** an Execution Authority grant — each consequential mutation still requires independent SunRey authorization.

## Integrations

- **SFF3-004 shared protocol** — canonical serialization and `SFF_SETTLEMENT_CAPSULE_V1` domain hashing via `packages/sff-shared-foundations`.
- **ATLAS Conditional Settlement Engine** — `bindEscToConditionalSettlement` composes with settlement option commitments.
- **ATLAS Settlement Certificates** — certificate slot binding without posting journals.
- **PRISM Universal Financial Rail** — route references and provider finality profiles (simulation adapters only).
- **Settlement resilience (SFF3-014)** — `planCapsuleSettlementRecovery` preserves material terms and requires provider status queries when external state is uncertain.
- **Evidence Vault** — immutable lifecycle history sealing.
- **NEXUS** — reserved message and Proof-of-Economic-Intent ports only; no second messaging protocol.

## Posture

- `ENVIRONMENT=simulation`
- No `LIVE_*` activation
- No ledger posting or Execution Authority issuance from this module

## Verification API

`verifyEconomicSettlementCapsule` checks schema, signature, nonce and idempotency ownership, expiration, quote and reservation validity, dependency satisfaction, tenant binding, and replay sets.

Selective disclosure profiles: `OPERATIONAL`, `INSTITUTIONAL`, `AUDIT_MINIMAL`.

## Cryptographic fixtures

Regression vectors live in `vectors.ts` and are asserted by `esc.test.ts` and `tests/sff3-022-prism-esc.test.ts`.