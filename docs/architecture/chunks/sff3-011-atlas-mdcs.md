# SFF3-011 — ATLAS Multi-Domain Conditional Settlement Engine

**Owner:** `packages/treasury/src/atlas/mdcs`  
**Extends:** SFF3-007 CLT, SFF3-009 EGSE, SFF3-010 IMPC, canonical Kernel / Ledger / payments / custody ports  
**Capability:** Multi-domain conditional settlement orchestration (simulation only).

Does not post journals, mint, activate production, or flip `LIVE_*` flags. Institutions and the canonical ledger remain authoritative for balances and irreversible history.