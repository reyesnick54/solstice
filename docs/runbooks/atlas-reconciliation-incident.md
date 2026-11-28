# ATLAS reconciliation incident runbook

**When:** `RECONCILIATION_MISMATCH` or `CONFLICTING_SETTLEMENT_EVIDENCE`.

## Steps

1. Stop blind retries — coordinator cannot post ledger corrections autonomously.
2. Compare provider finality evidence with ATLAS settlement certificates.
3. Move exception to `STATUS_QUERY_PENDING` and execute provider query.
4. If mismatch persists, route to `COMPENSATION_REQUIRED` with Treasury and Settlement Controller approval.
5. Propose compensating journal entries; never edit original journals.

**Never:** Silence-rewrite financial history or delete Evidence Vault records.