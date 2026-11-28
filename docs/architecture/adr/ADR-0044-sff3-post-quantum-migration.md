# ADR-0044 SFF3 post-quantum migration

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** SFF3 / NEXUS / security plane  
**Depends on:** ADR-0025, ADR-0024, ADR-0009

## Decision

1. NEXUS encrypted channels inherit **CryptoSuite** agility from `packages/security` and ADR-0024 algorithm IDs.
2. SFF3 ports carry algorithm metadata by reference; they do not embed key material.
3. Migration is coordinated with chain PQC rehearsal (Chunk 60); SFF3 does not introduce a parallel migration owner.
4. Until migration completes, Ed25519 remains simulation default; PQ ports stay non-production.