# ATLAS restart recovery runbook

**When:** Worker crash, PostgreSQL restart, or full-stack restart during settlement.

## Steps

1. Reload durable operation and exception state from persistence (or in-memory store in simulation).
2. Reclaim worker leases only after prior lease expiry — one active lease per exception.
3. Replay idempotent consumer effects; duplicate callbacks must be no-ops.
4. For operations in `SUBMISSION_UNKNOWN`, run provider query before submit retry.
5. Run chaos regression gate: `packages/payments/src/atlas/settlement-resilience/chaos.ts`.

**Acceptance:** No duplicate financial execution; uncertain payments remain in explicit exception states.