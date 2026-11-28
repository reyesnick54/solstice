# ADR-0041 SFF3 native asset restrictions

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** SFF3 / PRISM  
**Depends on:** ADR-0026, ADR-0031, ADR-0036

## Decision

1. PRISM may **request** custody reservations and chain operations; it may not create supply.
2. Fiat ↔ native conversion flows through Exchange and custody ports with Kernel gating.
3. SFF3 capability objects set `mayMintSunRey` and `mayMintMoonRey` to false.
4. Production activation firewall and Chunk 71 mint remain the only issuance paths (inactive on `main`).