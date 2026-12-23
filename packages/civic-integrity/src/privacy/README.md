# CIP privacy plane (Wave 7, ADR-0055)

Cross-cutting layer **X**. `legalReviewState: RESEARCH_REQUIRED`.

| Module | What it does |
| --- | --- |
| `participation-tokens.ts` | Per-epoch blind participation tokens (RFC 9474 via `@solstice/security/blind-rsa`); token key registry; epoch registry; record keys; issuer emergency revocation |
| `sanctions.ts` | Sanctions on a recordPseudonym (exclusion for K epochs, level reset); no issuer involved |
| `vouchers.ts` | Blind reward vouchers in power-of-two denominations; voucher authority; redemption with a spent-serial port |
| `dp.ts`, `dp-budget.ts`, `dp-seed-store.ts` | Exact discrete Laplace releases, per-epoch and lifetime epsilon budgets, sealed seeds |
| `hybrid-co-sign.ts`, `attestation-keys.ts`, `voucher-authority.ts`, `issuer-registry-hybrid.ts`, `sealed-state.ts` | Ed25519 + ML-DSA-65 co-signatures and ML-KEM-768 + X25519 sealed state |
| `../verification/attested-job.ts` | Epoch gate in an attested job; sealed psi_e mapping erased at window close |

## What each party learns

| Party | Can learn | Cannot learn |
| --- | --- | --- |
| Credential issuer | The person, their tier and that they asked for a token in an epoch; a blinded message | The token, the epoch pseudonym, the record key, any ballot or reward |
| SunRey operator | Per registration: issuer, tier, epoch pseudonym, recordPseudonym (sealed); voucher issuance by epoch pseudonym (blinded messages) | A person; which redemption came from which epoch pseudonym |
| Chain observer | Redemptions: epoch, denomination, serial, recipient (once on chain) | Any registration, ballot or person |

## Rules a deployment must keep

- Token issuance for an epoch closes before registration opens, and clients add random delay. Without this,
  issuance order links people to registrations (measured in `tests/wave7-linkability.test.ts`).
- Wallets redeem vouchers late and to fresh addresses.
- Revocation is the issuer refusing the next epoch's token. There is no revocation handle.

## Not built yet

- On-chain voucher redemption (EMIT_EPOCH v3 to a reward pool, `RedeemVoucher` op, spent-serial state, expiry
  burn). Until then SkyRey is paid through EMIT_EPOCH v2.
- A real enclave provider behind `AttestedComputePort` (the simulation is labelled `SIMULATION_ATTESTATION`).
