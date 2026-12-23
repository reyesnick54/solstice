# SkyRey Wave 7 — Privacy plane (CIP layer X)

**Legal review state:** `RESEARCH_REQUIRED`. Simulation and testnet only.

Wave 7 replaces Wave 6 `SIMULATION_ISSUER_LINKABLE` credentials with **blind BBS** presentations,
pays rewards through **blind RSA vouchers** (RFC 9474 fallback per ADR-0054), keeps **viewpoints**
out of durable storage, adds **digest-only revocation**, an **off-consensus DP budget** for published
aggregates, and a **hybrid Ed25519 + ML-DSA-65** settlement signer profile.

## Components (`packages/civic-integrity/src/privacy/`)

| Module | Role |
| --- | --- |
| `params.ts` | Frozen `skyrey.privacy.params.testnet.v1` |
| `credentials.ts` | Blind BBS issuance and selective disclosure |
| `vouchers.ts` | Blind RSA voucher issue / verify; `voucherSerial` replaces pseudonym→address maps |
| `revocation.ts` | Append-only revocation by `credentialDigest` only |
| `dp-budget.ts` | Epsilon budget ledger; Laplace noise helper for simulation exports |
| `viewpoints.ts` | In-memory viewpoint cells drained before persistence |
| `hybrid-pq.ts` | Settlement signing domain + hybrid suite id |
| `linkability-game.ts` | Seeded adversary games (P7.10) |

## Cryptography owners

| Concern | Owner | Pin |
| --- | --- | --- |
| BBS+ credentials | `packages/security/src/skyrey-bbs.ts` | `@digitalbazaar/bbs-signatures@3.1.0` |
| Blind vouchers | `packages/security/src/skyrey-blind-voucher.ts` | `@cloudflare/blindrsa-ts@0.4.6` |
| Hybrid settlement | `packages/security` `signHybrid` / `verifyHybrid` | `@noble/post-quantum@0.5.4` |
| On-chain blind BBS (future) | `packages/sunrey-chain/rust` zkryptium `=0.9.0` | not activated in this wave |

## Threat model (three parties)

| Party | Can learn | Must not learn |
| --- | --- | --- |
| **Credential issuer** | KYC identity at issuance; blind issuance digests | Which ballot/nullifier or voucher serial belongs to that person |
| **SunRey operator** | Epoch pseudonyms, nullifiers, voucher serials, settlement digests | Identity fields joined to `epochPseudonym`, `nullifier`, or `voucherSerial` |
| **Chain observer** | `EMIT_EPOCH` recipient strings (opaque serials or addresses) | Identity; link serial→person without external metadata |

**Accepted residual risks** (measured in `wave7-linkability.test.ts`):

1. **Redemption address reuse** — issuer plus chain observer can correlate.
2. **Redemption timing** — documented; primary adversaries remain below bound without extra metadata.
3. **Two issuers** — dual-credential fraction configurable in the linkability game config.

## Static enforcement (CIP I3)

- `cip-i3-privacy-plane-identity-link` in `tools/architectural-linter/src/skyrey-constitution.ts` forbids
  types and event schemas that combine identity fields with privacy-sensitive linkage fields.

## Tests

- `packages/civic-integrity/tests/wave7-hybrid-pq.test.ts` (P7.9)
- `packages/civic-integrity/tests/wave7-linkability.test.ts` (P7.10)

## External audit package

See `docs/security/skyrey-wave7-crypto-audit/`.