# SkyRey Wave 7 — privacy plane

**Legal review state:** `RESEARCH_REQUIRED`. Design record: ADR-0055. Audit package: `docs/security/skyrey-wave7-crypto-audit/`.

| Prompt | What is on main | Code |
| --- | --- | --- |
| P7.1 | Simulator v2, rolling core, absolute C4 level, dead-zone sides, chance-corrected collusion; `testnet.v2` recorded **BLOCKED** (honest flags 55‰ at a 30% brigade, slow infiltration fails liveness); v1 replay unchanged | `verification/simulator/run-v2.ts`, `calibration.ts`, `params.ts` |
| P7.2 / P7.3 | Per-epoch blind participation tokens (RFC 9474); epoch pseudonym from the token; record keys for track records | `privacy/participation-tokens.ts`, `packages/security/src/blind-rsa` |
| P7.4 | Epoch gate in an attested job (simulated enclave); sealed mapping erased at window close; durable seal holds digests only | `verification/attested-job.ts`, `verification/viewpoint-erasure.ts` |
| P7.5 | Blind vouchers in power-of-two denominations; exact share check; one issuance per epoch pseudonym | `privacy/vouchers.ts` |
| P7.6 | Off-chain redemption; on-chain `EMIT_EPOCH` v3 reward pool and `NATIVE_ASSET_REDEEM_VOUCHER` V2 with RFC 9474 verification and an authority-certified voucher key (testnet only) | `privacy/vouchers.ts`, `crates/native-assets/src/voucher_signature.rs`, `redeem_voucher.rs` |
| P7.7 | Revocation by refusing issuance; emergency issuer removal; pseudonymous sanctions | `privacy/participation-tokens.ts`, `privacy/sanctions.ts` |
| P7.8 | Exact discrete Laplace; k = 10 suppression; per-epoch and lifetime budgets; sealed seeds | `privacy/dp.ts`, `dp-budget.ts`, `dp-seed-store.ts` |
| P7.9 | Ed25519 + ML-DSA-65 co-signatures; ML-KEM-768 + X25519 sealed state | `privacy/hybrid-co-sign.ts`, `sealed-state.ts`, `packages/security/src/envelope-hybrid-kem.ts` |
| P7.10 | Linkability games and audit package | `tests/wave7-linkability.test.ts`, `docs/security/skyrey-wave7-crypto-audit/` |

## Parameters

- Tokens: one RSA-2048 blind key per issuer, tier and epoch; one token per person per epoch.
- Vouchers (`skyrey.privacy.vouchers.testnet.v1`): denominations 2^10 to 2^40 minor units; expiry 12 epochs.
- DP (`skyrey.privacy.dp.release.testnet.v1`): suppress below 10; lifetime epsilon 20 per dataset; per-epoch
  limit from `skyrey.privacy.dp.params.testnet.v1`.

## Residual risks

Bearer record keys; two-issuer holders; issuance timing (mandatory ordering rule); redemption timing and address
reuse; RSA not post-quantum for unforgeability. See ADR-0055.

Wave 11 closure: [SKYREY_COMPLETION_REPORT.md](./SKYREY_COMPLETION_REPORT.md).
