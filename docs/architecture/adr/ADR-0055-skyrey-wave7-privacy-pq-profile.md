# ADR-0055 — SkyRey Wave 7 privacy plane post-quantum profile

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** PARTIAL (P7.8–P7.9 privacy-plane key profile)  
**Affected subsystem:** `packages/civic-integrity/src/privacy`, `packages/security`  
**Depends on:** ADR-0053, ADR-0054, ADR-0009, ADR-0025  
**`legalReviewState`:** RESEARCH_REQUIRED

## Context

Wave 7 adds the CIP **privacy plane** (layer X): blind credentials, sealed operator state,
DP budget accounting, and blind voucher issuance (later prompts). Cryptography must reuse
`packages/security` (CryptoSuite, `signHybrid` / `verifyHybrid`, envelopes) and
`@noble/post-quantum@0.5.4` per ADR-0054.

## Decision (P7.9)

### Hybrid signatures (off-chain governance records)

Privacy-plane **issuer registry** mutations, **attestation key** registrations (P7.4),
**voucher key** registrations and **voucher authority** records (P7.5) carry:

| Component | Algorithm | Where verified |
| --- | --- | --- |
| Classical | Ed25519 | On-chain / existing SunRey authority paths (unchanged this wave) |
| Post-quantum | ML-DSA-65 | Evidence Vault co-signature (`cip.privacy.hybrid_co_signature.v1`) |

Both signatures use `SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1` with policy **REQUIRE_ALL**
(`signHybrid` / `verifyHybrid` in `packages/security/src/crypto-hybrid.ts`).

### Hybrid KEM for sealed state

Operator-sealed blobs (track-record store, ψ_e mapping before erasure, DP draw seeds) use
**ML-KEM-768 + X25519** (`ml_kem768_x25519` from `@noble/post-quantum/hybrid.js`) to derive
the AES-256-GCM DEK wrapping key (`packages/security/src/envelope-hybrid-kem.ts`,
`ENVELOPE_SCHEMA_VERSION_HYBRID_KEM = 2`).

### On-chain migration path

Consensus verification of SkyRey **authority keys** remains **Ed25519-only** in this wave
(no change to SunRey/MoonRey/SkyRey consensus bytes or state roots). The ML-DSA-65
co-signature is recorded alongside registry events in the Evidence Vault. A future consensus
ADR may require hybrid or PQ-primary authority keys at a height-activated boundary; until
then, chain observers verify Ed25519 only and may optionally verify vault PQ co-signatures
out of band.

### What is not post-quantum (explicit limits)

| Mechanism | PQ status | Mitigation in this wave |
| --- | --- | --- |
| BBS+ / blind BBS credentials (ADR-0054) | **Not PQ** (pairing-based unforgeability) | Proofs are zero-knowledge; past presentations stay unlinkable even to a future quantum adversary; short credential lifetimes bound exposure |
| Blind voucher cryptography | Same as BBS until migration | No fixed ratio to scores (I1); vouchers are not civic measures |
| On-chain Ed25519 authority keys | Classical | Vault ML-DSA co-signatures; migration path above |
| OpenDP noise (off consensus) | Classical RNG at worker boundary | DP budget ledger only on operator plane |

A **PQ anonymous-credential** migration (pairing replacement or hash-based credentials) is a
later program decision, not Wave 7.

## Consequences

- `packages/security/src/crypto-inventory.ts` lists `skyrey-privacy-hybrid-signing` and
  `skyrey-privacy-hybrid-kem-seal`.
- Tests: `packages/civic-integrity/tests/wave7-hybrid-pq.test.ts`.
- No new Rust consensus code in P7.9.