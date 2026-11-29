# SFF3-034 — NEXUS Sovereign Economic Identity Protocol

**Capability:** `sunrey-nexus-sovereign-economic-identity`  
**Owner:** `packages/identity/src/nexus`  
**Family:** NEXUS (simulation only)

## Purpose

Establish **SovereignEconomicIdentity (SEI)** — a portable, cryptographically verifiable **communication** identity for humans, enterprises, institutions, AI agents, machines, and productive assets. SEI authenticates NEXUS relays and approved applications without exposing unnecessary personal data and **without** granting financial execution authority.

## Canonical reuse

| Concern | Owner |
| --- | --- |
| Human / enterprise identity | `packages/identity` |
| Verifiable credentials | `packages/identity/src/verifiable-credentials` |
| ATLAS Agent Passport | `packages/sunrey-agent/src/institutional-firewall/passport.ts` |
| HIN economic identity | `packages/human-economic-contribution/src/identity` |
| NEXUS family ports | `packages/sovereign-financial-fabric/src/nexus` (types); SEI verification in `packages/identity/src/nexus` |
| Key separation doctrine | `packages/sff-shared-foundations/src/keys/key-separation.ts` |

## Identity method

W3C DID Core and Verifiable Credentials alignment through existing VC adapters. See `NEXUS_SEI_IDENTITY_METHOD` in code for interoperability limits and threat assumptions.

## Non-goals

- No public searchable registry of private customer identities
- No on-chain publication of raw identity, contacts, or message metadata
- No `Execution Authority` or journal posting from communication credentials
- No `LIVE_*` or production financial capability

## Tests

- `packages/identity/src/nexus/nexus.test.ts`
- `tests/sff3-034-nexus-sovereign-economic-identity.test.ts`
- `tools/architectural-linter/src/sff3-034-nexus-constitution.test.ts`