# SFF3-058 — Complete application host loss

1. Confirm `ENVIRONMENT` remains `simulation` on replacement hosts.
2. Restore PostgreSQL from latest **encrypted** backup; run `npm run qualify:backend-db` when available.
3. Redeploy from pinned `SUNREY_SOURCE_COMMIT`; apply migrations to `SUNREY_SCHEMA_MIGRATION_HEAD`.
4. Run `npm run chaos:sff3-058` before resuming financial mutations.
5. Enable scoped degraded mode until reconciliation backlog is cleared.