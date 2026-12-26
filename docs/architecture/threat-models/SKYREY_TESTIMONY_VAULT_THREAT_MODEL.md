# SkyRey Threshold Testimony Vault — threat model

**Status:** Engineering pre-audit (simulation posture; vault switched off on `main`).  
**Method:** STRIDE per trust boundary, following [reybeam.md](../../threat-models/reybeam.md).  
**Scope:** Wave 10 threshold testimony vault — `packages/civic-integrity/src/testimony` and declared capability `skyrey-testimony-vault`.  
**Coverage register:** `skyrey-threat-register.json` rows **T1**–**T10** (enforced in CI via `npm run check:skyrey-threats`).  
**Related:** [ADR-0058](../adr/ADR-0058-skyrey-threshold-testimony-vault.md), [ADR-0053](../adr/ADR-0053-civic-integrity-protocol.md), [ADR-0055](../adr/ADR-0055-skyrey-wave7-privacy-plane.md), [SKYREY_SCORE_BLINDNESS.md](../SKYREY_SCORE_BLINDNESS.md).

## Assets

| ID | Asset | Sensitivity |
| --- | --- | --- |
| TV-A1 | Testimony plaintext (victim/partner field data) | **Critical** — never public |
| TV-A2 | Data encryption key (DEK) before Shamir split | **Critical** |
| TV-A3 | Shamir key shares (3-of-5) per custodian | **High** — single share insufficient |
| TV-A4 | `commitmentDigest` + public metadata | **Public** — chain and APIs |
| TV-A5 | Custodian-set definition and version anchor | **Public** — integrity-critical |
| TV-A6 | DP aggregate release artefacts | **Public** — must resist re-identification |
| TV-A7 | Partner registration and authentication | **Operational** |
| TV-A8 | Evidence Vault seals for vault operations | **Audit** |

## Actors

| Class | Capability |
| --- | --- |
| Registered documentation partner | Encrypts testimony at edge; holds consent records offline |
| Custodian operator | Stores one Shamir share; participates in quorum aggregation |
| SunRey platform | At most one share; runs simulation orchestration only in Wave 10 |
| Verifier / public reader | Sees commitments, month buckets, DP releases only |
| State adversary | Legal compulsion, jurisdiction-wide seizure |
| Malicious insider | Abuse of ops access at SunRey or custodian |
| Network observer | Metadata on partner ↔ protocol traffic |

## Trust boundaries

1. **TB-PART** — Witness ↔ partner (out of protocol scope; partner duty of care).
2. **TB-ENC** — Partner plaintext ↔ partner-encrypted package (P10.3).
3. **TB-CUST** — Encrypted package ↔ custodian share stores (P10.4).
4. **TB-ANCH** — Protocol ↔ SunRey Chain `EvidenceAnchor` (P10.2).
5. **TB-AGG** — Custodian quorum ↔ aggregation enclave (P10.6).
6. **TB-REL** — Aggregation ↔ verification gate ↔ DP release (P10.7).

## Named adversaries (T1–T10)

| ID | Adversary | Control that stops it | Test file | Test name |
| --- | --- | --- | --- | --- |
| **T1** | State compels SunRey to hand over everything it holds | SunRey holds at most **one** Shamir share; ciphertext useless without quorum | `packages/civic-integrity/tests/wave10-threat-t1-sunrey-share-cap.test.ts` | `T1 — SunRey compulsion: one operator share cannot reconstruct data key` |
| **T2** | State compels every custodian in its jurisdiction | Shares spread across **≥3 jurisdictions**; no jurisdiction holds **≥3** shares (threshold) | `packages/civic-integrity/tests/wave10-threat-t2-jurisdiction-quorum.test.ts` | `T2 — single-jurisdiction compulsion holds fewer than threshold shares` |
| **T3** | Malicious insider at SunRey or one custodian | Single share / ops role cannot decrypt; dual-control on custodian-set changes; audit seals | `packages/civic-integrity/tests/wave10-threat-t3-insider.test.ts` | `T3 — malicious insider (SunRey + one custodian) still below threshold` |
| **T4** | Compromised partner after submission | Partner deletes local copies per policy; protocol never stores plaintext; rotate partner keys | `packages/civic-integrity/tests/wave10-threat-t4-compromised-partner.test.ts` | `T4 — protocol stores commitments only; quorum decrypts without partner after intake` |
| **T5** | Harvest-now-decrypt-later (quantum) | ML-KEM-768 + X25519 hybrid envelope (`packages/security/src/envelope-hybrid-kem.ts`) for sealed shares | `packages/civic-integrity/tests/wave10-threat-t5-hndl.test.ts` | `T5 — custodian share wraps use ML-KEM-768 + X25519 hybrid envelope` |
| **T6** | Re-identification from released aggregates | k-threshold + ε-DP counts + no fine-grained cells; month buckets only publicly | `packages/civic-integrity/tests/wave10-threat-t6-reidentification.test.ts` | `T6 — k-threshold and discrete-Laplace DP suppress small cells over seeded runs` |
| **T7** | Traffic and volume analysis | Month bucket timing; minimal public metadata; no per-testimony URLs on chain | `packages/civic-integrity/tests/wave10-threat-t7-traffic-analysis.test.ts` | `T7 — public anchor and chain payload expose month bucket only (no per-testimony URLs)` |
| **T8** | Forged or replayed testimony package | Partner auth + commitment digest + replay window on anchor height | `packages/civic-integrity/tests/wave10-threat-t8-forged-package.test.ts` | `T8 — retargeted envelope fails intake commitment binding` |
| **T9** | Custodian returns bad share | Shamir verify + share commitment; reject quorum | `packages/civic-integrity/tests/wave10-threat-t9-bad-share.test.ts` | `T9 — bad custodian share is dropped; quorum still decrypts` |
| **T10** | Coercion of witness to withdraw or confirm | Protocol records commitment only; consent withdrawal off-chain; no witness identity on chain | `packages/civic-integrity/tests/wave10-threat-t10-coercion.test.ts` | `T10 — protocol paths reject witness identity fields; withdrawal stays off-chain` |

Additional compulsion scenarios (including early T1/T2 aggregation checks) also live in `packages/civic-integrity/tests/wave10-compulsion.test.ts`.

## STRIDE by component (selected)

| Component | STRIDE | Threat | Control | Test pointer |
| --- | --- | --- | --- | --- |
| TB-ENC | Tampering | Ciphertext altered in transit | AEAD + key commitment (P10.3) | `wave10-envelope.test.ts` |
| TB-ANCH | Information disclosure | Plaintext in anchor payload | `EvidenceAnchor` digest + allow-listed fields only | `wave10-intake.test.ts` |
| TB-REL | Information disclosure | Small-cell re-identification | k-threshold + discrete Laplace DP + budget ledger (P10.7) | `wave10-dp-release.test.ts`, **T6** |
| TB-REL | Tampering | Release without gate | Aggregates require verification gate path (P10.7) | `wave10-dp-release.test.ts` |

## Residual risks (plain language)

1. **Partner sees plaintext before encryption** — A malicious or coerced partner at intake time defeats cryptographic splitting; this wave does not replace partner diligence or off-line consent practice.
2. **Witness coercion offline** — On-chain commitments cannot prevent a witness from being forced to lie or recant outside the protocol (**T10**).
3. **Aggregate reconstruction with external data** — DP lowers risk but does not eliminate linkage if an attacker holds rich auxiliary databases (**T6**).
4. **Timing metadata** — Month buckets reduce precision; they do not hide that a partner submitted during a given month (**T7**).
5. **Vault disabled** — Wave 10 simulation cannot prove production custodian behaviour until Wave 11 qualification completes. Production enablement follows the P11.7 activation state machine only (not a runtime flag flip).