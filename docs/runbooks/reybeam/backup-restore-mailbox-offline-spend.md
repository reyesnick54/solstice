# Runbook — ReyBeam backup and restore (mailbox + offline spend)

Simulation only. Application PostgreSQL holds ReyBeam durable tables under schema
`reybeam` (migrations `db/customer/migrations/V076__reybeam_durable.sql` through
`V078__reybeam_identity_mailbox.sql`). **Not a ledger.**

## 1. Preconditions

```bash
npm run db:up
npm run db:migrate
npm run sunrey-ops -- database status
npm run sunrey-ops -- database verify
```

## 2. Backup scope

| Store | Owner | Notes |
| --- | --- | --- |
| `reybeam.inbox` / `outbox` / `dedup_index` | `packages/persistence/src/reybeam` | Offline ingress/egress |
| Identity mailbox tables (V078) | same | Messaging durable view |
| Offline spend tombstones | `packages/reybeam/src/durable/dedup.ts` | `spent` / `expired` |
| Ledger journals | `packages/ledger` | Authority-required; separate backup |

Encrypt backups through the existing ops backup envelope (`packages/sunrey-chain/src/ops/backup.ts`).
Do not copy raw credentials into ordinary archives.

## 3. Engineering restore-test (application DB)

```bash
npm run sunrey-ops -- database restore-test
```

This exercises the Chunk 55 simulation restore path; it does not replace ReyBeam-specific
PITR validation.

## 4. ReyBeam point-in-time drill (domain)

```bash
npm run reybeam:dr-drill
```

Implementation: `packages/reybeam/src/ops/dr-drill.ts`. Restores durable snapshot,
relational memory fixture, mailbox dedup tombstones, and ledger **fixture** journals;
verifies Wave 1 invariants and `debits === credits`.

## 5. PostgreSQL integration verification

```bash
npm run test:persistence
```

## 6. Failure handling

- `CONTENT_HASH_MISMATCH` → fail closed; do not apply partial relational import.
- Ledger imbalance after restore → stop writes; escalate per `docs/runbooks/sre/ledger-invariant-failure.md`.
- Never invent journals during restore.

Related: `docs/runbooks/database-pitr.md`.