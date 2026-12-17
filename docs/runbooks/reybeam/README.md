# ReyBeam operational runbooks

Simulation only. ReyBeam live capabilities `reybeam-offline-transfer` and
`reybeam-offline-messaging` remain `LICENSE_REQUIRED` and inactive.

| Runbook | Purpose |
| --- | --- |
| [incident-response.md](./incident-response.md) | First response, evidence, escalation |
| [kill-switch-procedures.md](./kill-switch-procedures.md) | Infrastructure-scoped halts |
| [reconciliation-double-spend-recovery.md](./reconciliation-double-spend-recovery.md) | Suspected offline double-spend |
| [backup-restore-mailbox-offline-spend.md](./backup-restore-mailbox-offline-spend.md) | Mailbox + offline spend PITR |
| [partition-handling.md](./partition-handling.md) | Relay / store-and-forward partitions |
| [disaster-recovery-drill.md](./disaster-recovery-drill.md) | Engineering DR drill |

Money still settles only through `ActionIntent` → Compliance Kernel → signed
Execution Authority → `Ledger.postJournal`. HOLD, BLOCK, DEFER, and
REQUIRE_MANUAL_REVIEW post nothing and still seal evidence.