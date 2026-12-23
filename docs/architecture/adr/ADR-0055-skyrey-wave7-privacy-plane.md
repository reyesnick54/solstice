# ADR-0055 — SkyRey Wave 7 privacy plane

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** PARTIAL (testnet only; real enclave provider and Blind BBS migration pending)  
**Affected subsystem:** `packages/civic-integrity/src/privacy`, `packages/civic-integrity/src/verification/attested-job.ts`, `packages/security`  
**Depends on:** ADR-0053, ADR-0054, ADR-0009, ADR-0025  
**`legalReviewState`:** RESEARCH_REQUIRED

This ADR replaces two earlier ADR-0055 files (`…-privacy-pq-profile.md` and `…-privacy-revocation.md`) that
were merged in parallel with the same number.

## Context

The privacy plane must stop any single party, and the issuer and a chain observer together, from linking a
person to a ballot, rating, nullifier, viewpoint, track record or reward (I3). Threat model:

- **Credential issuer** knows people's identities.
- **SunRey operator** runs the database, the verification job and the settlement and voucher signers.
- **Chain observer** sees every transaction.

## Decision 1 — verifier credentials are per-epoch blind participation tokens

**Finding.** ADR-0054 pins `@digitalbazaar/bbs-signatures` 3.1.0 for TypeScript. Its exports
(`lib/index.js`) are `generateKeyPair`, `secretKeyToPublicKey`, `sign`, `verifySignature`, `deriveProof` and
`verifyProof`: there is no blind issuance and no pseudonym proof. `zkryptium =0.9.0` has both, but only in
Rust, with no TypeScript or WASM verifier in the repo.

The first Wave 7 merge worked around this by having the issuer sign a hash of the holder's secret and by
sending the secret itself to SunRey at registration. Both broke I3: the issuer could recognise its signed
commitment, and the operator held every holder secret and a stable credential digest. That code is removed.

**Decision.** Use RFC 9474 RSA blind signatures (RSABSSA-SHA384-PSS-Randomized), the ADR-0054 row 5 fallback,
through `@cloudflare/blindrsa-ts` 0.4.6 wrapped in `packages/security/src/blind-rsa`:

- Each partner issuer publishes one blind RSA key per **tier and epoch**, registered with two approvers in
  `ParticipationTokenKeyRegistry`. The key choice discloses the tier; nothing else is disclosed.
- The issuer runs its personhood check outside SunRey and blind-signs **one token per person per epoch**. It
  sees only a blinded message.
- At registration SunRey verifies the token, derives the epoch pseudonym from it
  (`participationEpochPseudonym`), and rejects a second use.
- Track records continue through a holder-generated **Ed25519 record key**. The recordPseudonym is its
  fingerprint, and the record key signs (epoch, epoch pseudonym) at registration. The issuer never sees the
  record key. One record key registers once per epoch.
- Per-claim nullifiers stay `H(psi_e, claim, epoch)` (Wave 6), so one token gives one ballot per claim.

**Migration.** Move to Blind BBS with pseudonyms (one credential, many unlinkable contexts) once a TypeScript or
WASM verifier for the pinned zkryptium construction exists. That would remove per-epoch issuance.

## Decision 2 — revocation, tiers and sanctions (P7.7)

- **No revocation handle exists.** Revocation is the issuer refusing the next epoch's token; at most one epoch
  of exposure.
- **Emergency removal of a whole issuer** takes two approvers and applies from a named epoch.
- **Tiers** (BASIC, ESTABLISHED) describe the issuer's check and are separate from verifier levels L0 to L3,
  which come only from track records.
- **Sanctions** (exclusion for K epochs, level reset) attach to the recordPseudonym in
  `RecordPseudonymSanctionStore`. They never involve the issuer.

## Decision 3 — viewpoints only inside an attested job (P7.4)

- `AttestedComputePort` runs the epoch gate. `SimulatedAttestedEnclave` (label `SIMULATION_ATTESTATION`)
  returns only:
  - capped weights and clusters by epoch pseudonym;
  - per-claim targets, conditions and gate metrics;
  - model digests;
  - updated Wilson counters (sealed).
- It signs `{codeDigest, inputDigest, outputDigest, parameterSetVersion}` with a registered attestation key.
- Per-voter b_v and f_v never leave the job.
- The sealed psi_e → recordPseudonym mapping is erased when the challenge window closes. Each erasure is an
  event that carries digests only.
- **Public replay** re-derives gate decisions from anchored reveals and published capped weights.
- **Sealed replay** re-runs the job and must reproduce the attested output digest.

## Decision 4 — blind reward vouchers (P7.5, P7.6 off chain)

- Shares are decomposed into power-of-two denominations (2^10 to 2^40 minor units). The remainder below the
  smallest denomination carries forward and is never rounded up.
- Each voucher is a random 32-byte serial, blind-signed under the epoch's key for its denomination (RFC 9474).
  The authority checks that the requested denominations equal the share exactly, and issues once per epoch
  pseudonym.
- Redemption verifies the key, the epoch, the denomination, the signature and expiry, then spends the serial
  once through a `SpentSerialStore` port.

**On chain (testnet and development only; mainnet rejects both ops).** `EMIT_EPOCH` v3 funds a per-epoch reward
pool instead of crediting epoch pseudonyms. `NATIVE_ASSET_REDEEM_VOUCHER` (payload V2) carries the prepared
message, the RFC 9474 signature, the voucher key (SPKI DER) and the settlement authority's Ed25519 certificate over
`H('sunrey/skyrey/voucher_key_certificate/v1' ‖ u64 epoch ‖ u128 denomination ‖ spki)`. Consensus checks that:

- the certificate verifies under the registered settlement authority (F1);
- the parsed epoch and denomination match, and the denomination is a power of two;
- the RSASSA-PSS (SHA-384) signature verifies, with a key of at least 2048 bits;
- the serial digest has not been spent and the pool is not expired.

The expired remainder is burned. Verification uses the RustCrypto `rsa` crate `=0.9.8` (MIT OR Apache-2.0,
verification only; RUSTSEC-2023-0071 concerns private-key operations and does not apply). This amends ADR-0054.

The first P7.6 merge verified `SHA-256(seed ‖ message)` with a seed derived from a public string, so anyone could
mint vouchers and drain a testnet pool. Its empty `zkryptium` feature flag verified nothing. Both are removed, and
redemption payload V1 is rejected.

## Decision 5 — differential privacy for published aggregates (P7.8)

- Noise uses an exact discrete Laplace sampler (Canonne, Kamath and Steinke 2020, Algorithms 1 and 2), with
  integer arithmetic and a rational epsilon.
- Randomness comes from a per-epoch secret seed (sealed, `dp-seed-store.ts`), never from the beacon.
- Cells below k = 10 are suppressed before noise and spend no budget.
- Each release spends both the per-epoch ledger budget and a lifetime per-dataset budget, with epsilon rounded
  up.
- DP never touches gate decisions, settlement or emission (I1).

## Decision 6 — hybrid post-quantum key profile (P7.9)

- **Hybrid signatures.** Issuer registry entries, attestation keys and voucher-authority records are
  co-signed with Ed25519 + ML-DSA-65 (`signHybrid` / `verifyHybrid`, REQUIRE_ALL).
- **Sealed state** (track records, the psi_e mapping, DP seeds) uses an ML-KEM-768 + X25519 envelope
  (`envelope-hybrid-kem.ts`).
- **On chain**, authority keys stay Ed25519 in this wave; the ML-DSA co-signature is kept in the Evidence Vault.

| Mechanism | Post-quantum? | Note |
| --- | --- | --- |
| Blind RSA tokens and vouchers | No (RSA unforgeability) | Blindness is unconditional, so past tokens and vouchers stay unlinkable even to a future quantum adversary; per-epoch keys bound forgery exposure |
| On-chain authority keys | No (Ed25519) | ML-DSA co-signatures in the vault; consensus migration needs its own ADR |
| Sealed state | Yes (hybrid KEM) | — |

## Residual risks (measured in `wave7-linkability.test.ts`)

- **Bearer record keys.** A record key can be handed to someone else.
- **Two issuers.** A person accepted by two issuers holds two tokens per epoch; the per-issuer cap iota bounds
  the effect.
- **Issuance timing.** Correlating issuance with registration narrows candidates. Token issuance must close
  before registration opens, and clients add random delay.
- **Redemption.** Timing and address reuse can link redemptions; wallets should redeem late and to fresh
  addresses.

## Consequences

- `packages/security/src/crypto-inventory.ts` lists `skyrey-privacy-blind-rsa`, `skyrey-privacy-hybrid-signing`
  and `skyrey-privacy-hybrid-kem-seal`.
- An independent cryptography audit is required before mainnet (`docs/security/skyrey-wave7-crypto-audit/`).
