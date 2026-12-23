# Threat model — SkyRey Wave 7 privacy plane

## Assets

- Verifier **natural-person identity** (held only at credential issuer during KYC).
- **Verifier secrets** (32-byte seeds; never sent to operator or chain).
- **Epoch pseudonyms** (`psi_e`), **nullifiers**, **ballot commitments/reveals** (operator stores pseudonyms only).
- **Blind voucher payloads** and **voucher serials** (operator + chain see serials; not identities).
- **Track-record weights** (`recordPseudonym`) — influence only, never coin balances (I1).

## Adversaries

1. **Issuer** — honest-but-curious; knows identities at issuance.
2. **SunRey operator** — controls DB, verification job, settlement signer.
3. **Chain observer** — sees all anchored transactions and `EMIT_EPOCH` distributions.
4. **Issuer + chain observer** — colluding pair (residual risk when users reuse redemption addresses).

## Security goals

- **I3:** No durable join between identity and ballots, ratings, nullifiers, viewpoints, track-record keys used on ballots, or reward redemption.
- **Unlinkability:** Cross-epoch ballot privacy via fresh `epochPseudonym` derived from client secret.
- **Blind rewards:** Settlement does not maintain a pseudonym→address table; users unblind voucher signatures locally.

## Out of scope

- Consensus-validators verifying BBS on-chain (future zkryptium Rust path).
- Production OpenDP releases (budget ledger is simulation-only).