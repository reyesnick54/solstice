# ADR-0037 SFF3 canonical authority ownership

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** SFF3  
**Depends on:** ADR-0036, ADR-0031

## Decision

| Authority | Owner |
| --- | --- |
| SunRey fiat journals | `packages/ledger` via `Ledger.postJournal` + Execution Authority |
| Native coin state | `packages/sunrey-chain` + `packages/custody` |
| Eligibility | `packages/kernel` |
| Signed mutation capability | `packages/permissions` Execution Authority |
| External bank balances | Provider systems (ATLAS reads; never writes) |
| SFF3 family contracts | `packages/sovereign-financial-fabric` (types only) |

ATLAS, PRISM, and NEXUS coordinate; they do not own accounting truth.