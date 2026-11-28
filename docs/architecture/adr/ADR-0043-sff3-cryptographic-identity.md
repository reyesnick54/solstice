# ADR-0043 SFF3 cryptographic identity

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** SFF3 / NEXUS  
**Depends on:** ADR-0007, ADR-0009, ADR-0036

## Decision

1. Economic actors authenticate through **SunRey Identity** (`packages/identity`).
2. NEXUS channel authenticity uses the canonical crypto suite registry; no second PKI.
3. Mandates and agent proposals narrow authority; they may not widen Kernel proofs.
4. Session and device trust events remain in the identity bounded database.