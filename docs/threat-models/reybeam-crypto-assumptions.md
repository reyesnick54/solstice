# ReyBeam cryptographic assumptions (pre-audit)

**Status:** Simulation / engineering only — not legal advice, not a certification claim.  
**Owners:** `packages/reybeam` (COSE profile, wire and transport framing), `packages/security` (CryptoSuite, HMAC, Ed25519 providers).  
**Related ADRs:** [ADR-0050](../architecture/adr/ADR-0050-reybeam-signature-pq-profile.md), [ADR-0051](../architecture/adr/ADR-0051-reybeam-device-custody-pq-hsm-provider.md).

This document records what ReyBeam code on `main` actually assumes and what production adapters must supply before live activation. Negative regression vectors live in `packages/reybeam/tests/crypto-negative.test.ts`.

## Algorithm profile (COSE, Wave 0–5)

| Purpose | Structure | Allowed IANA `alg` values | Binding |
| --- | --- | --- | --- |
| Device / transport authenticity | `COSE_Sign1` | EdDSA (`-8`), ES256 (`-7`) | Protected map + `crit` over `alg`, ReyBeam profile version (`256`), domain separator (`257` = `reybeam.sunrey.v1`) |
| Message / object confidentiality (shape) | `COSE_Encrypt0` | A256GCM (`3`), ChaCha20-Poly1305 (`24`) | Same protected header discipline |

Encoding and decoding enforce:

- Integer-only COSE header labels (no string keys such as `sim-mac` in COSE header maps).
- No duplicate labels across protected and unprotected buckets.
- Algorithm must match the decode purpose (`sign` vs `encrypt`).

Transport frames (`packages/reybeam/src/transport/cose-transport-frame.ts`) embed `COSE_Sign1` over a canonical inner payload that binds the routing header to opaque ciphertext. Relays verify framing without decrypting application content.

**Auditor note — live AES-GCM / ChaCha20:** The ReyBeam COSE profile on `main` does not yet admit standard `iv` / `partial-iv` header parameters. Simulation paths either wrap plaintext in inner canonical CBOR (`messaging/envelope.ts`) or use an inner HMAC envelope inside the ciphertext (`messaging/sealed-payload.ts`). Production E2E adapters must introduce an approved nonce/IV story (likely via `packages/security` `KeyProvider`) before claiming semantic security under nonce reuse or replay of ciphertext.

## Key lifecycle and separation

| Key / secret | Lifetime | Trust boundary | Code touchpoints |
| --- | --- | --- | --- |
| Device Ed25519 (classical) | Long-lived offline identity | Signer proves device intent, **not** Execution Authority | Transport `ReyBeamTransportFrameSigner` / verifier ports; ADR-0050 |
| Execution Authority HMAC | Short-lived, Kernel-issued | Sole ledger mutation permission | `packages/permissions`, `services/accounts`; ReyBeam records copies inside settlement stamps |
| Settlement stamp HMAC (`stampKey`) | Deployment / gateway secret (simulation: fixture string) | Binds object identity + envelope digest + recorded EA metadata after Kernel path | `settlement/settlement-stamp.ts` |
| Simulation message sealing secret | Conversation / test fixture | Inner HMAC-SHA256 over plaintext inside COSE ciphertext | `messaging/sealed-payload.ts` |
| Agent capability token HMAC | Bounded by `issuedAt` / `expiresAt` | Gateway admission; binds `identityId`, `deviceId`, allowed actions | `gateway/capability-token.ts` |

Device keys and Execution Authority must never be interchangeable: offline signatures and stamps are evidence for Kernel evaluation; only verified Execution Authority unlocks `Ledger.postJournal` (repository constitution).

## Secure element / HSM trust (simulation posture)

On `main`, `PRODUCTION_HSM_KMS_CONFIGURED` remains `false` platform-wide. ReyBeam domain types do not embed raw key material. Engineering simulations use:

- Node `node:crypto` Ed25519 for transport frame tests.
- `@solstice/security` HMAC-SHA256 helpers for stamps, sealing, and gateway tokens.

**Production expectation (ADR-0051, open):** Device private keys should originate from a reviewed secure element or HSM profile exposed through `packages/security` `KeyProvider`, not from static strings in application config. The secure element is trusted to:

- Refuse export of private key material.
- Apply user presence / PIN policy where product requires it.
- Sign only payloads presented by the ReyBeam client with correct domain separation.

ReyBeam domain code must remain agnostic to vendor APIs; adapters perform signing behind ports.

## Replay and time windows

| Artifact | Replay control on `main` | Gap / consumer responsibility |
| --- | --- | --- |
| Wire `beamIdHex` | `createSeenIdRegistry` rejects conflicting canonical bytes under the same id (`CONFLICTING_BEAM_ID`) | Wall-clock expiry enforcement is not centralized in `wire/validate.ts`; consumers must compare `expiresAtUnixSeconds` to trusted time before acting |
| Parent / child wire frames | `validateParentExpiry` prevents child deadlines later than parent | Propagation helpers cap child expiry when valid |
| Settlement stamp | HMAC binds `envelope_digest`, `object_id`, and EA fields; `verifyOfflineSettlementStamp` checks object binding | EA freshness (`expiresAt`) delegated to `verifyExecutionAuthority` port |
| Agent capability token | `expiresAt`, revocation set, identity/device match, per-action allow list | Infrastructure rotates signing secrets out of band |
| Transport / messaging receipts | `ingestScopedReceipt` enforces issuer sequence monotonicity per scope | `sim-ed25519` receipt authentication is structural simulation only — no live signature verify on `main` |

## Simulation-only constructs (flagged, not production crypto)

1. **`sealMessagingPayloadB64` / `openSealedMessagingPayloadB64`** — Deterministic COSE wrapper with inner HMAC; identical plaintext yields identical on-wire bytes (documents missing random IV in simulation). Integrity is real HMAC-SHA256; confidentiality against an attacker who sees multiple messages is **not** claimed.
2. **`sealMessagingContentForSimulation`** — CBOR inside `COSE_Encrypt0` without live AEAD.
3. **Scoped receipt `authentication.scheme: sim-ed25519`** — Placeholder signatures for receipt schema conformance.

Do not extend these with custom primitives; production should wire existing CryptoSuite providers from `packages/security`.

## Regression tests

`packages/reybeam/tests/crypto-negative.test.ts` covers:

- COSE algorithm / domain downgrade attempts.
- Deterministic sealing (nonce reuse visibility) and MAC key confusion.
- Ed25519 transport signature tampering, cross-key verification, and cross-frame signature transplant.
- Settlement stamp key confusion and digest replay.
- Gateway capability identity/device binding and HMAC secret mismatch.
- Wire expiry inheritance and `beamId` replay with altered payload.

Codec encode-time header validation: `packages/reybeam/src/codec/codec.test.ts`.