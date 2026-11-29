# SFF3-036 — NEXUS end-to-end encryption and messaging layer security

**Status:** IMPLEMENTED (simulation profile)  
**Owner:** `packages/sovereign-financial-fabric/src/nexus/messaging`  
**Capability:** `sunrey-sff3-nexus-e2e-encryption`

## Summary

NEXUS messaging provides MLS-shaped group state, KeyPackage publication, relay-opaque ciphertext delivery, and epoch-bound application encryption for direct, group, institution-managed, AI-agent, and machine enterprise sessions. The active cipher profile is `SUNREY_NEXUS_MLS_SIMULATION_V1` (HKDF-SHA256 + AES-256-GCM + ECDSA-P256). **This is not RFC 9420 wire interop** until a reviewed OpenMLS (or equivalent) binding is integrated.

## MLS library evaluation

| Candidate | Maturity | Blocker for this repository |
| --- | --- | --- |
| OpenMLS (Rust) | Reviewed reference | No CI-stable Node binding with interop vectors on `main` |
| ping-openmls-sdk | Active third party | Supply-chain and mobile-first packaging not qualified |
| openmls-wasm | Experimental | Incomplete interop harness |

See `MLS_LIBRARY_EVALUATION` in `mls-library-evaluation.ts` for forward-secrecy and post-compromise limitations.

## Security properties (accurate claims)

- **Relay confidentiality:** Relays store padded export ciphertext and opaque conversation refs; they do not hold epoch secrets.
- **Membership binding:** KeyPackages bind device credentials and identities; expired or revoked credentials are rejected.
- **Plaintext fallback:** Prohibited — decrypt failures return `REFUSE`.
- **Financial key separation:** `NEXUS_MESSAGING_DEVICE` keys are not wallet or Execution Authority keys.
- **Helios / AI:** Plaintext requires participant status plus explicit grant (delegation, data-use purpose, provider restriction).
- **Residual metadata:** Opaque conversation refs, epoch numbers, padded sizes, and delivery timing remain visible to relays.

## Post-quantum agility

`NEXUS_PQ_READINESS` records ML-KEM / ML-DSA evaluation via `packages/security` simulation IDs only. Hybrid PQ is **not qualified** for production.

## Adversarial coverage

Tests in `nexus-messaging.test.ts` cover relay decrypt refusal, unauthorized senders, removal after commit, replay, forged KeyPackages, mac failures, credential expiry/revocation, Helios denial, and secret redaction.