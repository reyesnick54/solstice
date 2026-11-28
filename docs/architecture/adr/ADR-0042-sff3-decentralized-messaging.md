# ADR-0042 SFF3 decentralized messaging

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** SFF3 / NEXUS  
**Depends on:** ADR-0036, information-market architecture

## Decision

1. NEXUS payload types are **ciphertext references**; raw payment credentials and PII stay off chain and out of durable logs.
2. Commercial negotiation messages are not `ActionIntent` until materialized through governed workflows.
3. `packages/information-market` and consent/clean-room owners enforce purpose binding.
4. AI models may summarize negotiated terms for humans; they may not sign or authorize.