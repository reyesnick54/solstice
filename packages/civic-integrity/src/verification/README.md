# Wave 6 — Proof-of-Bridged-Verification (L3)

Verifier-facing state uses **pseudonyms only** (I3). The protocol never stores verifier secrets,
account ids, KYC, email, phone, device ids, or wallet addresses next to ballots or rewards.

- Stable `VerifierPseudonym` is derived client-side from a 32-byte secret.
- Per-epoch `EpochPseudonym` (`psi_e`) and ballot `nullifier` are domain-separated digests.
- Influence weights come from track records, never coin balances (I1).

Simulation credentials use `SIMULATION_ISSUER_LINKABLE` until Wave 7 blind vouchers ship.