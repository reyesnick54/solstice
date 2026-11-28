# ADR-0040 SFF3 cross-rail settlement

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** SFF3 / PRISM  
**Depends on:** ADR-0036, ADR-0029, payments-rails architecture

## Decision

1. PRISM orchestrates quotes and submissions across simulated fiat, stablecoin, and native rails.
2. Fiat settlement posts only through authorized ledger paths.
3. Native asset movement uses custody and chain owners; PRISM does not mint.
4. Fixed SunRey/MoonRey ratios are prohibited; Exchange quotes remain regulatory-gated simulation.
5. Cross-rail idempotency reuses `packages/events` operation coordination.