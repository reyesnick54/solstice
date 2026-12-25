# ADR-0058: SkyRey Wave 10 — Threshold Testimony Vault

**Status:** Accepted (simulation)  
**legalReviewState:** `RESEARCH_REQUIRED` (all activation parameters)

## Context

Wave 10 introduces the Threshold Testimony Vault: firsthand testimony enters only through registered partners, encrypted at the partner, with data keys split 3-of-5 across custodians. Public artefacts carry commitment digests, partner id, custodian-set id/version, and month bucket only.

## Retention addendum (defaults)

| Parameter | Default | Review |
| --- | --- | --- |
| Sealed package + share retention | 10 years from month bucket end | `RESEARCH_REQUIRED` |
| Witness withdrawal custodian deadline | 30 days | `RESEARCH_REQUIRED` |
| Partner retention hold maximum | 365 days | `RESEARCH_REQUIRED` |
| Aggregate suppression *k* | 5 | `RESEARCH_REQUIRED` |
| Shamir threshold / total | 3 / 5 | `RESEARCH_REQUIRED` |

Evidence Vault rows store **digests only** for protocol lifetime. Published aggregate DP releases are immutable; withdrawal cannot recall a published aggregate.

Whether any hold type other than partner retention extension is lawful: `RESEARCH_REQUIRED` (not implemented).

## Deletion

Deletion completes when **n − t + 1 = 3** `ShareDestructionAttestation` records exist; the sealed package is removed and a `TestimonyTombstoneV1` is anchored. On-chain commitments remain (salted hashes).

## Owner

`packages/civic-integrity/src/testimony/` — score-blind and money-blind; Shamir and AEAD primitives in `packages/security`.