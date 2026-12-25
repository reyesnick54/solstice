# ADR-0058 — SkyRey Threshold Testimony Vault (Wave 10)

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** PARTIAL (P10.1 decision record; vault code lands P10.2–P10.10)  
**`legalReviewState`:** RESEARCH_REQUIRED  
**Depends on:** ADR-0053, ADR-0055, ADR-0057; live capability `skyrey-testimony-vault`

## Context

Firsthand testimony about institutional harm can inform **patterns** about public
institutions and jurisdictions. It must never become a protocol finding about an
individual person, never flow into civic scores or measures, and never be readable
as plaintext by SunRey, custodians alone, or verifiers.

Wave 10 defines the **Threshold Testimony Vault**: partner-encrypted testimony,
3-of-5 Shamir-split data keys across independent custodians, hash-only chain
anchors, and public outputs only through custodian-quorum aggregates that are
differentially private, k-thresholded, and accepted by the verification gate.

## Purpose

- Testimony may inform **institutional conduct patterns** only (categories, regions,
  months) — never findings about a named or identifiable person.
- SunRey does not operate witness intake: no public form, witness accounts, or
  witness-facing app. Intake is only through registered human-rights documentation
  partners using informed consent and do-no-harm practice.

## Pipeline

| Stage | Prompt | Property |
| --- | --- | --- |
| Partner encryption | P10.3 | Plaintext encrypted at partner; data key never held whole by SunRey |
| 3-of-5 custody | P10.4 | Shamir shares across five custodians; SunRey holds at most one share |
| Hash-only anchor | P10.2 | `EvidenceAnchor` carries commitment digest and public metadata only |
| Custodian quorum aggregation | P10.6 | Shares recombined only inside custodian quorum logic; `TestimonyPlaintext` consumed only in `src/testimony/aggregation` |
| DP k-threshold release | P10.7 | Aggregates pass verification gate; lifetime DP budget (`SkyReyDpBudgetLedger`) |
| Transparency log | P10.8 | Cosigned append-only audit log before custodian action |
| Retention / withdrawal | P10.9 | Crypto-shredding and partner-signed withdrawal |
| Activation gate | P10.10 | Capability and entry-point hardening |

## Custody rules

- Five custodians in at least **three jurisdictions**; **threshold 3-of-5**.
- SunRey holds **at most one** share; **no jurisdiction** may hold as many shares as
  the threshold.
- Custodian sets are **versioned** and **anchored** before use.

## Public and on-chain data

Public artefacts and chain anchors carry **only**:

- Commitment digest
- Partner id
- Custodian-set id and version
- Month bucket (`YYYY-MM`, UTC)

Never: names, contact details, precise location finer than ISO 3166-2 first-level
administrative region, device identifiers, IP addresses, free text, or fields about
a victim or alleged perpetrator as a person.

## Switched off on `main`

`TESTIMONY_VAULT_ENABLED` is `false` as const in
`packages/civic-integrity/src/testimony/types.ts` (not a `LIVE_*` flag). Capability
`skyrey-testimony-vault` stays `LICENSE_REQUIRED`. No code path in Wave 10 enables
production vault use.

### Activation prerequisites (Wave 11 / P10.10 — not satisfied on `main`)

- Licence reference recorded for `skyrey-testimony-vault`
- Executed partner agreements with registered documentation partners
- Five independent custodians under contract
- Cryptography audit of Shamir, envelope, and aggregation paths
- Counsel review (`legalReviewState` remains `RESEARCH_REQUIRED` until external sign-off)

None of these exist on `main`; activation is out of scope for Wave 10 engineering.

## Invariants

Testimony vault logic inherits CIP I1–I7 where applicable. Additionally:

- Testimony is **score-blind and money-blind**: `src/testimony` must not import
  measures, emission, reward, API surfaces, models, vouchers, fees, or Exchange code.
- Plaintext types are not importable outside `src/testimony`.

## Owners

| Concern | Owner |
| --- | --- |
| Protocol testimony logic | `packages/civic-integrity/src/testimony` |
| Crypto primitives (Shamir, AES-GCM+AAD, hybrid KEM) | `packages/security` |
| Evidence Vault append | `packages/evidence` |
| Chain anchor application | `packages/sunrey-chain` (`EvidenceAnchor` family) |

Do not create parallel vault, ledger, or testimony packages.