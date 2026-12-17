# Runbook — ReyBeam reconciliation after suspected double-spend

Simulation only. **Do not auto-journal to force a match.**

## 1. Detect

Signals:

- `ReyBeamDedupDigestConflictError` or quarantine reason `ENVELOPE_DIGEST_CONFLICT`
- Second settlement attempt for the same `object_key` with a spent tombstone (`reason: spent`)
- Idempotency key replay with differing payload hash

Inspect offline spend state:

```bash
npm run test:persistence
```

Persistence coverage lives in `tests/persistence/reybeam-durable.test.ts` and
`tests/persistence/reybeam-mailbox.test.ts`.

## 2. Freeze observation path

Engage `REYBEAM_OFFLINE_TRANSFER` / `REYBEAM_SETTLEMENT_INGRESS` scopes per
[kill-switch-procedures.md](./kill-switch-procedures.md).

## 3. Plan recovery (domain)

`planDoubleSpendRecovery` in `packages/reybeam/src/ops/reconciliation-double-spend.ts`
returns actions only — `auto_journal` is always `false`.

Allowed actions:

- `FREEZE_OBJECT_KEY`, `QUARANTINE_INGRESS`, `SEAL_EVIDENCE`, `KERNEL_REVIEW_REQUIRED`
- `COMPENSATING_JOURNAL_VIA_KERNEL_ONLY` when a human-approved compensating entry is required

## 4. Ledger correction

1. Submit `ActionIntent` to the Compliance Kernel.
2. On ALLOW only, verify signed Execution Authority.
3. Post compensating journal via `Ledger.postJournal` with a **new** idempotency key.

HOLD, BLOCK, DEFER, and REQUIRE_MANUAL_REVIEW settle nothing and still seal evidence.

## 5. Close

```bash
npm run reybeam:dr-drill
npm run lint:architecture
```

Related: `docs/runbooks/sre/reconciliation-break.md`, `docs/runbooks/sre/ledger-invariant-failure.md`.