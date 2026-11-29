# SFF3-058 — Database loss

1. Stop writers; enter `FINANCIAL_READ_ONLY` where supported.
2. Restore from encrypted backup or supported point-in-time snapshot.
3. Run persistence integrity and reconciliation gates (`packages/persistence/src/production/recovery`).
4. Never invent balancing journal entries on restore.
5. Document measured RPO in incident evidence.