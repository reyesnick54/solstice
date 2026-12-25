# Threshold testimony vault (Wave 10)

Partner-encrypted firsthand testimony with 3-of-5 custodian key shares, on-chain commitments only, and differentially private aggregates after gate approval.

- **Switched off:** `TESTIMONY_VAULT_ENABLED` is `false`; capability `skyrey-testimony-vault` is `LICENSE_REQUIRED`.
- **Simulation only:** intake and anchoring APIs return `CAPABILITY_DISABLED` unless `ENVIRONMENT` is `simulation` and the vault flag remains false (Wave 10 rehearsal posture).
- **Score-blind / money-blind:** this tree must not import `src/measures`, `src/reward`, `src/emission`, or SkyRey coin paths; nothing outside `src/testimony` may import `src/testimony/plaintext`.
- **Crypto primitives** live in `packages/security` (Shamir GF(2^8), proactive renewal, AEAD-HMAC commitment, RFC 9162 Merkle).

Plaintext never transits SunRey nodes. Public artefacts carry commitments, partner id, custodian-set id/version, and month bucket only.

## Retention (P10.8)

- Sealed packages and wrapped shares are deleted after the retention period (default **10 years** from the month bucket end).
- Evidence Vault records keep **digests only**, for the life of the protocol.
- Published aggregate DP releases stay public; **a witness withdrawal cannot recall an aggregate already published**.

## Deletion and withdrawal

Crypto-shredding completes when at least **n − t + 1 = 3** custodians record `ShareDestructionAttestation` entries (3-of-5). The sealed package is removed and a `TestimonyTombstoneV1` is anchored. Witness withdrawal is partner-signed; custodians act within the withdrawal deadline (default 30 days).

All parameters are `legalReviewState: RESEARCH_REQUIRED` (ADR-0058).