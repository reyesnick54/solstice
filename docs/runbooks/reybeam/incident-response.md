# Runbook — ReyBeam incident response

Simulation / preproduction only.

## 1. Classify

| Symptom | Likely plane | Severity |
| --- | --- | --- |
| Duplicate settlement attempt / digest conflict | Offline spend + ledger reconciliation | SEV1 |
| Mailbox flood or abuse deny spike | Messaging abuse controls | SEV2 |
| Cross-partition relay stall | Transport / store-and-forward | SEV2 |
| Durable corruption (`CONTENT_HASH_MISMATCH`) | Persistence adapter | SEV1 |

## 2. Preserve evidence

Seal Kernel decisions and durable ReyBeam events through the Evidence Vault.
Do not patch ledger journals in place; corrections are compensating entries with
Execution Authority.

## 3. Stabilize (infrastructure only)

```bash
npm run reybeam:ops -- status
npm run reybeam:ops -- kill-switches
```

Kill switches are engaged only through gateway/infrastructure scopes documented in
[kill-switch-procedures.md](./kill-switch-procedures.md). Agents, models, and the
control room cannot engage or widen them.

## 4. Domain recovery paths

- Double-spend suspicion → [reconciliation-double-spend-recovery.md](./reconciliation-double-spend-recovery.md)
- Backup/restore → [backup-restore-mailbox-offline-spend.md](./backup-restore-mailbox-offline-spend.md)
- Partition → [partition-handling.md](./partition-handling.md)

## 5. Verify before close

```bash
npm run integrity:check
npm run lint:architecture
npm test --workspace=@solstice/reybeam
npm run reybeam:dr-drill
```

With PostgreSQL available:

```bash
npm run db:up && npm run db:migrate && npm run test:persistence
```

Related: `docs/runbooks/sre/security-incident.md`, `docs/runbooks/sre/ledger-invariant-failure.md`.