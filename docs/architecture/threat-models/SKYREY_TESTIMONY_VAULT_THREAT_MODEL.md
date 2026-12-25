# SkyRey Threshold Testimony Vault — threat model

**Status:** Engineering pre-audit (simulation posture; vault switched off on `main`).  
**Method:** STRIDE per trust boundary, following [reybeam.md](../../threat-models/reybeam.md).  
**Scope:** Wave 10 threshold testimony vault — `packages/civic-integrity/src/testimony` and capability `skyrey-testimony-vault`.  
**Related:** [ADR-0058](../adr/ADR-0058-skyrey-threshold-testimony-vault.md), [ADR-0053](../adr/ADR-0053-civic-integrity-protocol.md), [ADR-0055](../adr/ADR-0055-skyrey-wave7-privacy-plane.md), [SKYREY_SCORE_BLINDNESS.md](../SKYREY_SCORE_BLINDNESS.md).

## Assets

| ID | Asset | Sensitivity |
| --- | --- | --- |
| TV-A1 | Testimony plaintext (victim/partner field data) | **Critical** — never public |
| TV-A2 | Data encryption key (DEK) | **Critical** — Shamir-split |
| TV-A3 | Custodian Shamir shares | **High** — one share insufficient |
| TV-A4 | Sealed ciphertext packages | **High** — no plaintext at SunRey |
| TV-A5 | Public commitment digests and anchors | **Public** — hash-only |
| TV-A6 | Aggregate release cells (counts) | **Medium** — DP + k-threshold |
| TV-A7 | Transparency / audit log | **Integrity** — detect unauthorized access |

## Named adversaries

| ID | Adversary | Control | Test proof (file) |
| --- | --- | --- | --- |
| **T1** | State compels SunRey (DB, ciphertexts, sealed operator state, one share, logs) | Threshold custody; SunRey holds ≤1 share; plaintext never stored | `packages/civic-integrity/tests/wave10-compulsion.test.ts` |
| **T2** | State compels all custodians in one jurisdiction (≤2 shares) | No jurisdiction holds ≥ threshold shares; 3 jurisdictions minimum | `packages/civic-integrity/tests/wave10-compulsion.test.ts` |
| **T3** | Malicious insider at SunRey **or** one independent custodian | 2-of-5 insufficient to reconstruct DEK | `packages/civic-integrity/tests/wave10-compulsion.test.ts` |
| **T4** | Compromised partner after submission | Partner API returns no data key post-submit; envelope uses Shamir-only recovery | `packages/civic-integrity/tests/wave10-compulsion.test.ts` |
| **T5** | Harvest-now-decrypt-later (quantum) | ML-KEM-768 + X25519 hybrid wrap for share transport (P10.3/P10.4) | `packages/security/src/envelope-hybrid-kem.ts` tests; future PQ rotation (Wave 11) |
| **T6** | Re-identification from released aggregates | k-threshold, cell bounding, lifetime DP budget (P10.7) | `packages/civic-integrity/tests/wave10-dp-release.test.ts` |
| **T7** | Traffic / volume analysis (who submits, when, how much) | Monthly buckets only on-chain; padded anchor batches (P10.2); no per-partner public counters | `packages/civic-integrity/tests/wave10-intake.test.ts` |
| **T8** | Forged / replayed / re-targeted packages | Partner signatures, idempotency keys, commitment domain separation | `packages/civic-integrity/tests/wave10-compulsion.test.ts` |
| **T9** | Custodian returns bad share | Share commitments + quorum combine identifies bad share; request completes with other honest shares | `packages/civic-integrity/tests/wave10-compulsion.test.ts` |
| **T10** | Coercion of witness to withdraw or confirm | Partner-signed withdrawal (P10.9); no SunRey witness contact surface | `packages/civic-integrity/tests/wave10-retention.test.ts` |

## Residual risks (plain language)

- A **malicious or compromised partner before encryption** sees plaintext. This wave
  does not prevent partner-side harm; it limits what SunRey and the protocol ever hold.
- **Simulation** custodians run in one process in Wave 10; production needs secure
  enclaves or MPC (Wave 11 decision).
- **Small-niche partners** may be identifiable from operational metadata despite
  public padding; operators must monitor partner registry exposure.

## STRIDE (summary)

| Boundary | Spoofing | Tampering | Repudiation | Info disclosure | DoS | Elevation |
| --- | --- | --- | --- | --- | --- | --- |
| Partner → intake | Partner Ed25519 | Commitment + package schema | Evidence Vault append | No plaintext at SunRey | Rate limits (future) | No gate bypass |
| Custodian → aggregation | CustodianDecision signatures | Share commitments | Transparency log (P10.8) | Quorum-only decrypt | Bad-share detection | Shares only to runtime |
| Aggregation → release | Gate decision | DP seed commit | Anchored releases | k-threshold + DP | Budget exhaustion | No measure linkage (I1) |