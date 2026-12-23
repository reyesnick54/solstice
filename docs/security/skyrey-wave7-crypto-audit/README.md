# SkyRey Wave 7 — cryptography audit package

Scope: the CIP privacy plane in `packages/civic-integrity/src/privacy`, `packages/civic-integrity/src/verification/attested-job.ts`
and `packages/security/src/blind-rsa`. Design record: `docs/architecture/adr/ADR-0055-skyrey-wave7-privacy-plane.md`.
`legalReviewState: RESEARCH_REQUIRED`. Nothing here is live; all keys in tests are generated per run.

## 1. Threat model

Parties: the credential issuer (knows identities), the SunRey operator (database, verification job, voucher
signer), and the chain observer. Goal (I3): no single party, nor the issuer and a chain observer together, can
link a person to a ballot, rating, nullifier, viewpoint, track record or reward. Out of scope: an operator that
also controls the issuer; network-level traffic analysis; compromised client devices.

## 2. Cryptographic inventory

| Use | Construction | Library (pinned) | Where |
| --- | --- | --- | --- |
| Participation tokens, vouchers | RFC 9474 RSABSSA-SHA384-PSS-Randomized, 2048-bit | `@cloudflare/blindrsa-ts` 0.4.6 | `packages/security/src/blind-rsa/blind-rsa.ts` |
| On-chain voucher verification | RSASSA-PSS SHA-384 verify; Ed25519 authority certificate over the voucher key | RustCrypto `rsa` =0.9.8 | `crates/native-assets/src/voucher_signature.rs` |
| Record keys | Ed25519 | Node `crypto` | `participation-tokens.ts` |
| Governance co-signatures | Ed25519 + ML-DSA-65, REQUIRE_ALL | `@noble/post-quantum` 0.5.4 via `signHybrid` | `hybrid-co-sign.ts` |
| Sealed state | AES-256-GCM DEK under ML-KEM-768 + X25519 | `@noble/post-quantum/hybrid.js` | `envelope-hybrid-kem.ts`, `sealed-state.ts` |
| DP noise | Exact discrete Laplace (Canonne–Kamath–Steinke 2020, Alg. 1–2) | none (integer arithmetic, `DetRng`) | `dp.ts` |
| Hashing | SHA-256 with length-prefixed domain tags | civic codec | `codec/hash.ts`, `codec/domains.ts` |

`@digitalbazaar/bbs-signatures` 3.1.0 remains as a library wrapper (`packages/security/src/bbs/civic-bbs.ts`)
but is not used for verifier credentials: it has no blind issuance or pseudonyms (ADR-0055 Decision 1).

## 3. Protocol transcripts

**Token issuance (per epoch).** Client: `nonce ← 32 random bytes`; `m = enc(schema) ‖ enc(epochId) ‖ nonce`;
`prepared = r32 ‖ m`; `(blinded, inv) = Blind(pk_issuer,tier,epoch, prepared)` → issuer. Issuer checks personhood,
tier, not revoked, not already issued this epoch → `BlindSign(sk, blinded)` → client `Finalize`.
Issuer transcript: `{personRef, tier, epochId, blinded, blindSig}`.

**Registration.** Client sends `{token = (issuerId, tier, epochId, prepared, sig), recordPk, Sig_record(H(epochId, psi_e))}`.
SunRey: issuer active and not emergency-revoked; key registered for (issuer, tier, epoch); embedded epoch matches;
`Verify(pk, sig, prepared)`; `psi_e = H(prepared)` unused; record signature valid; record key unused this epoch.
Stored: `{epochId, psi_e, recordPseudonym = H(recordPk), issuerId, tier, keyId, conflicts, languages, time}`.

**Voucher issuance.** For psi_e's share S (plus carry): denominations D = greedy powers of two; per voucher the
client sends `Blind(pk_epoch,d, r32 ‖ enc(schema) ‖ enc(epochId) ‖ u64(d) ‖ serial)`. The authority checks
multiset(D) exactly and signs once per psi_e. Transcript: `{epochId, psi_e, d, blinded}`.

**Redemption.** `{epochId, d, prepared, sig, recipient}`: key known; parsed epoch and d match; signature valid;
not expired; `serialDigest = H(epochId, d, serial)` not spent → credit d to recipient; mark spent.

## 4. Test vectors and tests

- RFC 9474 vectors are covered by the pinned library's own test suite; `blind-rsa.test.ts` exercises the wrapper
  (round trip, SPKI import, tamper, wrong key, pooled Node buffers, key size floor).
- `wave7-nullifiers.test.ts` (tokens and pseudonyms), `wave7-credential-revocation.test.ts`,
  `wave7-blind-vouchers.test.ts`, `wave7-voucher-redemption.test.ts`, `wave7-viewpoint-erasure.test.ts`
  (attested job), `wave7-dp-budget.test.ts` (exact pmf checks), `wave7-hybrid-pq.test.ts`,
  `wave7-linkability.test.ts`.

## 5. Linkability results (`wave7-linkability.test.ts`, N = 24, one seeded run)

| Adversary | Records held | Result |
| --- | --- | --- |
| Issuer | Issuance transcript | No shared field with registrations; order-matching at chance (≤ 4 of 24 hits allowed; expectation 1) |
| Issuer, ordering rule broken | Issuance transcript, registrations in issuance order | 6 of 6 linked — the ordering rule is mandatory |
| Operator | Registrations, voucher transcript, redemptions | No person stored; no shared field between transcript and redemptions; anonymity set = all 24 issuances |
| Issuer + chain observer | Issuance transcript, redemptions | No shared field |

## 6. Known gaps

1. Record keys are bearer secrets; reputation can be transferred.
3. A person accepted by two issuers holds two tokens per epoch (iota caps the influence).
4. RSA blind signatures are not post-quantum for unforgeability; blindness is unconditional.
5. The attested job is a simulation; a real enclave and its attestation chain are a later provider.
6. Per-epoch token issuance is heavier than Blind BBS pseudonyms; migration depends on a TypeScript verifier.

## 7. Questions for the auditor

1. Is per-tier, per-epoch keying sufficient to stop an issuer tagging individuals with distinct keys? (SunRey
   accepts exactly one registered key per issuer, tier and epoch.)
2. Is RSABSSA-SHA384-PSS-Randomized with 2048-bit keys adequate for a one-epoch lifetime, or should we require 3072?
3. Does the CKS sampler implementation over `DetRng` (SHA-256 counter mode, rejection sampling) preserve exactness?
4. Are there linkage channels through registration metadata (languages, conflicts) that need coarsening?
