# ADR-0045 SFF3 failure isolation

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** SFF3  
**Depends on:** ADR-0036, Chunk 167 launch-abort patterns

## Decision

1. ATLAS, PRISM, and NEXUS failures **do not** propagate into unauthorized ledger posts.
2. Settlement exceptions surface as `SettlementExceptionRaised` lifecycle stage mapped to canonical payment failure events; funds remain reserved or released per existing hold semantics.
3. Provider outages downgrade to observation-only mode; Kernel refuses when proofs cannot be satisfied.
4. No global financial kill switch; domain-scoped restrictions reuse governance-ops rehearsal types.