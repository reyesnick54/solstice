# SFF3-056 Cryptographic Assurance and Post-Quantum Migration Report

| Work package | SFF3-056 |
| --- | --- |
| Environment | simulation only |
| Canonical crypto owner | `packages/security` |
| SFF 3.0 integration owner | `packages/sovereign-financial-fabric/src/cryptographic-assurance` |

## Summary

SFF3-056 consolidates cryptographic assurance across ATLAS, PRISM, and NEXUS without creating parallel crypto packages. All material operations are registered in the cryptographic asset registry (canonical inventory plus SFF3 extensions). Messaging, custody, validator, and Execution Authority keys remain separated. Post-quantum mechanisms are limited to standards-based **sandbox** integration via `@noble/post-quantum@0.5.4`; this is not a quantum-proof or production certification claim.

## Current implementation

- **Classical signing:** Ed25519 via `node:crypto` (`sunrey-ed25519-v1` CryptoSuite).
- **Application MAC / authority:** HMAC-SHA256 via KeyProvider (isolated from validator consensus).
- **Confidentiality:** AES-256-GCM envelopes; ML-KEM-768 provider available for testnet rehearsal only.
- **NEXUS messaging:** `SUNREY_NEXUS_MLS_SIMULATION_V1` — MLS-shaped simulation; no RFC 9420 interop claim.
- **Commitments:** Domain-separated SHA-256 / HMAC constructions for PEI, ESC, VER, and institutional artifacts.

## Verified controls

- Key separation matrix enforced in assurance tests.
- Downgrade rejection for HMAC consensus and unknown suites.
- Revoked / expired credential rejection in signing scope validation.
- CSPRNG via `node:crypto` `randomBytes`; no insecure fallback in inventory.
- Negative conformance vectors in CI.
- Incident-response runbooks for device, relay, custody, validator, and library events.

## Identified weaknesses (documented)

- Full RFC 9420 MLS TreeKEM PCS not present in the simulation profile.
- Production HSM/KMS and production PQ provider not selected (`PRODUCTION_HSM_KMS_CONFIGURED` remains false).
- Hybrid-required roles not height-activated on mainnet.

## Experimental post-quantum capabilities

| Algorithm | Library | Classification |
| --- | --- | --- |
| ML-KEM-768 | `@noble/post-quantum@0.5.4` | Standards-based; sandbox-only |
| ML-DSA-65 | `@noble/post-quantum@0.5.4` | Standards-based; hybrid rehearsal |
| SLH-DSA-SHA2-128s | `@noble/post-quantum@0.5.4` | Experimental diversification |
| SIMULATION-* | `pq-simulation-provider` | Explicitly not NIST algorithms |

## Remaining migration requirements

See `PQC_MIGRATION_DEPENDENCY_GRAPH` in the integration module: coordinated validator, wallet, client, custody, and partner upgrades before any production PQ activation.

## Independent audit requirements

- Production HSM/KMS and ceremony provider qualification.
- MLS library interoperability and PCS review.
- Institutional credential PQ migration legal review.

## Programmatic report

`buildCryptographicAssuranceReport()` in `packages/sovereign-financial-fabric/src/cryptographic-assurance` emits a machine-readable summary for qualification pipelines.