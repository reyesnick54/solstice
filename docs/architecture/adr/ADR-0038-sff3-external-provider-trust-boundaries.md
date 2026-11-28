# ADR-0038 SFF3 external provider trust boundaries

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** SFF3 / ATLAS / PRISM  
**Depends on:** ADR-0036, Chunk 151/152 provider candidates

## Decision

1. Provider adapters remain **fixture and candidate** implementations.
2. External snapshots are **evidence class** inputs; they are not Execution Authority.
3. ATLAS `AtlasInstitutionalBankingProviderPort` treats provider balances as authoritative **only for external liabilities**.
4. PRISM settlement receipts require correlation to Kernel-allowed intents before ledger effects.
5. No live network calls from SFF3 foundations on `main`.