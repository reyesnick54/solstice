# ADR-0046 SFF3 jurisdictional activation

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** SFF3 / ATLAS / PRISM / NEXUS  
**Depends on:** ADR-0036, sunrey-production-operating-scope, jurisdiction policy engine

## Decision

1. SFF3 families respect **corridor eligibility** from operating-scope and Kernel jurisdiction proofs.
2. No country-specific regulatory logic is embedded in the fabric package; agents query the Kernel.
3. Family gates (`SIMULATION` … `PRODUCTION_ACTIVE`) compose with operating-scope matrices; they do not replace them.
4. Unknown corridors remain `RESEARCH_REQUIRED` and disabled per AGENTS.md hard rules.