# SFF3-011 — ATLAS Multi-Domain Conditional Settlement Engine

Canonical implementation: `packages/treasury/src/atlas/mdcs`.

## Scope

- `SettlementInstruction` and `SettlementLeg` models across institutional, ledger, chain, custody, FX, payment-provider, and future PRISM-stablecoin rails (gated independently).
- Deterministic settlement dependency graph with cycle prevention.
- Evidence-backed conditional predicates (no AI assertions).
- Full settlement lifecycle from `CREATED` through `COMPENSATED`.
- Rail-specific finality stages; HTTP acceptance is never treated as irreversible settlement.
- DvP / PvP only where `atomicExecutionSupported` is true; otherwise durable orchestration with reservations and idempotent legs.
- In-memory coordination with PostgreSQL schema `atlas.settlement_*` (V074) and transactional outbox integration via `packages/events`.
- Concurrency control via the existing `SpendabilityReservationCoordinator`.
- Authorization reevaluation hook before irreversible execution (`reevaluateBeforeIrreversible`).
- Recovery guidance that blocks blind resubmission after `SUBMISSION_UNKNOWN`.

## Non-goals

- No second financial ledger.
- No journal posting or Execution Authority issuance inside MDCS.
- No universal cross-ledger atomicity claims (`claimsUniversalAtomicity` is always `false`).
- `ENVIRONMENT` remains `simulation`; live rails stay disabled.

## Simulation harness

```bash
node --experimental-strip-types --disable-warning=ExperimentalWarning \
  --test packages/treasury/src/atlas/mdcs/mdcs.test.ts tests/sff3-011-atlas-mdcs.test.ts
```

Scenarios **A–G** are implemented in `runMdcsSimulationSuite`.