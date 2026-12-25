# Threshold Testimony Vault (Wave 10)

Firsthand testimony reaches the protocol only through registered human-rights documentation partners. **Switched off** in committed code (`TESTIMONY_VAULT_SIMULATION_ENABLED = false`); capability `skyrey-testimony-vault` stays `LICENSE_REQUIRED`.

## Retention

- Sealed packages and wrapped shares are deleted after the retention period (default **10 years** from the month bucket end).
- Evidence Vault records keep **digests only**, for the life of the protocol.
- Published aggregate DP releases stay public; **a witness withdrawal cannot recall an aggregate already published** (aggregates are not personal data rows).

## Deletion

Crypto-shredding completes when at least **n − t + 1 = 3** custodians record `ShareDestructionAttestation` entries (3-of-5). The sealed package is removed and a `TestimonyTombstoneV1` is anchored. The on-chain commitment (salted hash) remains; the tombstone proves the testimony can no longer be opened.

Witness withdrawal is partner-signed; SunRey never learns who the witness is. Custodians act within the withdrawal deadline (default 30 days).

All parameters are `legalReviewState: RESEARCH_REQUIRED` (ADR-0058).