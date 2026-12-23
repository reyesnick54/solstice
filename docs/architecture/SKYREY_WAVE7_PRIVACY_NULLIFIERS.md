# SkyRey Wave 7 — BBS pseudonyms and nullifiers (P7.3)

**Legal review state:** `RESEARCH_REQUIRED`

Wave 7 adds the CIP **privacy plane** (`packages/civic-integrity/src/privacy/`) with BBS+ selective
disclosure credentials (`@digitalbazaar/bbs-signatures` 3.1.0 via `packages/security/src/bbs/civic-bbs.ts`,
ADR-0054) and secret-derived nullifiers that the operator stores without identity fields (CIP **I3**).

## Operator / issuer / observer learnings (this change)

| Party | Can learn | Cannot learn |
| --- | --- | --- |
| Credential issuer | Tier, validity window, and pseudonym digest at issuance (Blind BBS is P7.2) | Ballots, claim nullifiers, or rewards from this PR alone |
| SunRey operator | `epochPseudonym`, registration nullifier spend, BBS presentation (tier/issuer/dates), `recordPseudonym` | Master secret, ballot secret, or link from on-chain nullifier to KYC |
| Chain observer | Anchored ballot nullifiers and commitments when wired | Master secret or registration nullifier preimage |

## Primitives

- `epochRegistrationNullifier(masterSecret, epochId)` — one registration per secret per epoch.
- `deriveBallotSecret` / `privacyClaimNullifier` — ballot nullifiers without `epochPseudonym` in the hash preimage.
- `privacyEpochPseudonym` — assignment id for the privacy registration path.
- `PrivacyEpochVerifierRegistry` — BBS presentation verification + nullifier ledger.

Wave 6 `claimNullifier(psi_e, …)` remains for the simulation linkable path until callers migrate.