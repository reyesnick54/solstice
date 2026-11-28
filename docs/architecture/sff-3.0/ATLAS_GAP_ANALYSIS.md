# ATLAS implementation gap analysis

Machine matrix: [`atlas-gap-matrix.json`](./atlas-gap-matrix.json) (`SFF3-WP-001` … `SFF3-WP-020`).

**Canonical owners to extend:** `packages/ledger`, `services/accounts`, `packages/evidence`, `packages/custody`, `packages/sunrey-exchange` (settlement), `packages/sunrey-chain` (finality receipts).

**Primary integration gap:** Exchange and custody still settle through in-memory coin/fiat ports with synthetic journal identifiers rather than `Ledger.postJournal` (documented in Phase A inventory). ATLAS modernization must **integrate** these paths without introducing a second ledger.

**Durability gap:** Account holds remain ephemeral (`hold-store.ts`) without a PostgreSQL adapter — extension on the accounts owner, not a new hold service.

**Strengths:** Phase 1 exit criterion passes at audited SHA; Kernel gating CI passes; Evidence Vault and EA verification are implemented.