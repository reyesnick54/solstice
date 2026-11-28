# PRISM implementation gap analysis

Machine matrix: [`prism-gap-matrix.json`](./prism-gap-matrix.json) (`SFF3-WP-021` … `SFF3-WP-040`).

**Canonical owners to extend:** `packages/payments`, `packages/kernel` (corridor policy filters), `packages/security/src/regulated/credentials`, `packages/sunrey-chain` (provider runtime), `services/accounts`.

**By-design gap:** No live bank, ACH, SWIFT, card network, or FX venue connectivity. All rails are `RailAdapter` simulations and Chunk 151 production-**candidate** fixtures. PRISM work packages target **programmable sandbox mechanics** and conformance, not `LIVE_*` activation.

**Orchestration gap:** Payment lifecycle durability through the transactional outbox (`packages/events`) requires PostgreSQL qualification beyond default in-memory demo paths.

**Strengths:** Regulatory scoring treats corridor compatibility as a **filter**, not a weighted score (constitution-aligned). Beneficiary mutation is not exposed to agents.