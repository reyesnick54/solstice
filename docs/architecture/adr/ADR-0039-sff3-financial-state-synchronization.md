# ADR-0039 SFF3 financial state synchronization

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** SFF3 / ATLAS  
**Depends on:** ADR-0036, ADR-0037

## Decision

1. SunRey customer positions are **ledger projections**; ATLAS never stores balances on domain accounts.
2. Reconciliation compares external provider snapshots to ledger projections using shared `Sff3CorrelationId`.
3. Mismatches emit canonical `ReconciliationMismatch` (or domain-specific mismatch events); they do not auto-adjust the ledger.
4. Helios may rank reconciliation tasks; it may not post compensating entries.