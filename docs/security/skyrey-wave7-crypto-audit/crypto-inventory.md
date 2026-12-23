# Cryptographic inventory

## Parameter set

`skyrey.privacy.params.testnet.v1` — see `packages/civic-integrity/src/privacy/params.ts`.

## Libraries (ADR-0054 pins)

| Use | Library | Version | License | Location |
| --- | --- | --- | --- | --- |
| BBS+ credentials (TS/WASM) | `@digitalbazaar/bbs-signatures` | 3.1.0 | BSD-3-Clause | `packages/security/src/skyrey-bbs.ts` |
| Blind vouchers (RFC 9474) | `@cloudflare/blindrsa-ts` | 0.4.6 | Apache-2.0 | `packages/security/src/skyrey-blind-voucher.ts` |
| Hybrid PQ signatures | `@noble/post-quantum` | 0.5.4 | MIT | `packages/security` `crypto-hybrid.ts` |
| Classical settlement | Node Ed25519 via `createEd25519SignatureProvider` | Node 22 | — | same |
| Planned on-chain BBS / blind BBS | `zkryptium` | 0.9.0 | Apache-2.0 | **not wired in this wave** |
| Planned DP releases | `opendp` | 0.17.0 | MIT | **interface only** (`dp-budget.ts`) |

## Cipher suites

| Profile | Suite id | Domain |
| --- | --- | --- |
| BBS credentials | `BLS12-381-SHA-256` (BBS draft) | header `sunrey/civic/bbs_credential/v1` |
| Hybrid settlement | `sunrey-hybrid-ed25519-mldsa-v1` | `sunrey/civic/settlement_signing/v1` |
| Legacy verifier credentials (Wave 6, deprecated) | `sunrey-ed25519-v1` | `sunrey/civic/verifier_credential/v1` |

## Key material

- Issuer BBS keys: derived from deterministic seeds in tests; production uses `KeyProvider` (not committed).
- Voucher issuer RSA keys: WebCrypto `RSA-PSS` 2048-bit; tests generate per simulation seed.
- Verifier secrets: client-held 32-byte seeds; `verifierPseudonymFromSecret` in `verification/identity.ts`.