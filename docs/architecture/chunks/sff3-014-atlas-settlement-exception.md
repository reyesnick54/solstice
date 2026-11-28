# SFF3-014 — ATLAS Settlement Exception, Recovery and Finality Controls

**Owner:** `packages/payments/src/atlas/settlement-resilience`  
**Capability:** `sunrey-atlas-settlement-resilience`  
**Extends:** SFF3 ATLAS institutional settlement (`packages/payments/src/atlas`), operation coordination (`packages/events/src/operation`), Evidence Vault, Chunk 167 domain-scoped emergency patterns.

Simulation only. Production, mainnet, and live regulated connectivity remain disabled. Not a second ledger, reconciliation engine, or global financial kill switch.

## Scope

- Canonical `SettlementException` model and failure classifications
- Durable recovery state machine with worker leases
- Rail-specific recovery policies (no universal external rollback)
- Reservation release rules for uncertain external payments
- Compensation proposals through existing accounting authorities (no coordinator posting)
- Institutional operations console (internal API)
- Configurable escalation thresholds and operational alerting
- Chaos harness for restart and provider ambiguity scenarios

## Dependencies

- ADR-0045 SFF3 failure isolation
- ADR-0040 SFF3 cross-rail settlement
- Payment side-effect recovery (`packages/payments/src/operation-recovery.ts`)