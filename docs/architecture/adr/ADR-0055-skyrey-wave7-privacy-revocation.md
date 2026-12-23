# ADR-0055 SkyRey Wave 7 privacy plane — credential lapse, renewal, and pseudonymous sanctions

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**`legalReviewState`:** RESEARCH_REQUIRED  
**Depends on:** ADR-0053, ADR-0054  

## Decision

Wave 7 credential withdrawal **must not** introduce revocation identifiers linkable from an
issuer or operator to a holder pseudonym. Withdrawal uses:

1. Short validity (≤ 4 UTC weeks) and renewal refusal for individuals.
2. Registry removal with two approvers for issuer emergencies (effective next epoch).
3. `recordPseudonym` sanctions in a sealed store for misconduct.

Track-record continuity uses the same 32-byte prover secret across renewal (same blind
commitment / `recordPseudonym`).

TypeScript BBS+ uses `@digitalbazaar/bbs-signatures@3.1.0`. Full blind issuance on validators
remains **zkryptium `=0.9.0`** when Rust paths land (ADR-0054); no parallel custom BBS.

## Gap

`@digitalbazaar/bbs-signatures` does not implement blind issuance APIs; engineering uses
commitment-based issuance with BBS+ signatures over disclosed attributes plus
`proverCommitmentHex` until zkryptium blind paths are wired for services. Documented here
instead of inventing pairing cryptography in TypeScript.