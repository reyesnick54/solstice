# ADR-0051 ReyBeam device key custody and PQ/HSM provider selection (deferred)

**Engineering status:** PROPOSED  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** NOT_IMPLEMENTED  
**Affected subsystem:** ReyBeam offline signing, `packages/security` KeyProvider / HSM ports  
**Depends on:** ADR-0009, ADR-0024, ADR-0025, ADR-0049, ADR-0050  
**Related records:** [`docs/security/pqc-provider-selection.md`](../../security/pqc-provider-selection.md) (chain/testnet only)

## Context

ReyBeam device keys sign offline envelopes and settlement **intents**. They are
not Execution Authority. Production ReyBeam still requires a decision on:

1. **Where device private keys live** (secure element, TPM, platform keystore,
   or HSM/KMS-assisted provisioning).
2. **Which post-quantum signing stack** backs the gated profile in ADR-0050
   (`reybeam-crypto/2-pq-candidate`) once platform PQ migration authorizes it.

SunRey already owns cryptographic infrastructure in `packages/security`.
`PRODUCTION_HSM_KMS_CONFIGURED` remains `false`. Chunk 60 selected
`@noble/post-quantum` for **development/testnet chain paths only** — that
selection does **not** extend to ReyBeam device custody or production counsel
sign-off.

Counsel and security architecture have **not** approved a ReyBeam provider
matrix. Wave 5 documentation must not pretend a vendor is chosen.

## Decision (current)

**Defer provider selection.** Engineering continues on simulation-only
`KeyProvider` injection and Ed25519 profiles per ADR-0050. No ADR row, live
capability, or documentation line may state that a secure-element vendor,
cloud HSM, or PQ library is the ReyBeam production standard.

### Candidates under evaluation (not selected)

| Option | Role | Status |
| --- | --- | --- |
| **A. Platform secure element / TPM** | Device-bound offline signing keys | `OPEN` — hardware matrix TBD |
| **B. Cloud HSM / KMS provisioning** | Issuance and rotation of device key material | `OPEN` — depends on `packages/security` production gate |
| **C. Software `KeyProvider` (simulation)** | Tests and CI only | `IN_USE` — simulation default |
| **D. PQ signing library (e.g. ML-DSA-65)** | Gated profile in ADR-0050 | `OPEN` — must align with ADR-0025 stage and counsel |
| **E. External hardware PQ module** | High-assurance offline PQ | `OPEN` — no vendor named |

**No option is selected for production ReyBeam.**

### What engineering may do before sign-off

- Reference CryptoSuite IDs from `packages/security` in ReyBeam profile metadata.
- Use injectable signers in tests (`packages/reybeam/src/testing/`).
- Document packet-budget impact of PQ signatures (ADR-0050).
- Record open questions in [`docs/reybeam/ENGINEERING_HANDBOOK.md`](../../reybeam/ENGINEERING_HANDBOOK.md).

### What engineering must not do

- Mark any ReyBeam custody or PQ path `CONFIRMED_BY_COUNSEL`.
- Activate live PQ negotiation on customer-value offline paths.
- Import raw HSM vendor SDKs into `packages/reybeam`.
- Create `packages/reybeam-hsm`, `packages/device-keystore`, or a second
  CryptoSuite registry.

## Consequences

- ADR-0051 remains **PROPOSED** until security architecture and counsel run
  a joint review.
- Production launch checklists must block on **explicit** updates to this ADR
  and to [`docs/reybeam/regulatory-control-matrix.json`](../../reybeam/regulatory-control-matrix.json)
  — not on implicit reuse of chain testnet PQ selection.
- Regulatory rows for offline signing stay `RESEARCH_REQUIRED` until counsel
  updates the matrix.

## Open questions (for security / counsel)

1. Whether offline transfer intents require secure-element non-exportable keys
   in all jurisdictions or only customer-funds corridors.
2. Whether borrowed-link helpers may ever hold wrapping keys vs ciphertext-only.
3. Whether PQ device signatures must be hybrid (classical + PQ) at launch.
4. HSM tenancy, key ceremony, and revocation when a device is lost.
5. Alignment with mobile wallet sync (`packages/sunrey-chain` wallet paths)
   without duplicating custody authority.

This ADR is **not** `CONFIRMED_BY_COUNSEL`. No provider is selected.