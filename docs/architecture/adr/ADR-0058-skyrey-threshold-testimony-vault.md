# ADR-0058 — SkyRey Threshold Testimony Vault (Wave 10)

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** IMPLEMENTED in simulation on `main`; remains **disabled** (`TESTIMONY_VAULT_ENABLED = false`)  
**`legalReviewState`:** RESEARCH_REQUIRED  
**Depends on:** ADR-0053, ADR-0055, ADR-0057; live capability `skyrey-testimony-vault`

## Context

Firsthand testimony about institutional harm can inform **patterns** about public
institutions and jurisdictions. It must never become a protocol finding about an
individual person, never flow into civic scores or measures, and never be readable
as plaintext by SunRey, custodians alone, or verifiers.

Wave 10 defines the **Threshold Testimony Vault**: partner-encrypted testimony,
3-of-5 Shamir key shares across independent custodians, hash-only on-chain
anchoring, custodian-quorum aggregation, and differentially private k-threshold
release that still passes the CIP verification gate.

This ADR records purpose, pipeline placement, custody rules, public artefact
limits, and why the vault ships **switched off** in simulation.

## Decision

### Purpose

- Firsthand testimony may inform **institutional** patterns only, never findings
  about an individual (CIP I2; `packages/civic-integrity/src/subjects.ts`).
- Testimony content is **score-blind and money-blind**: no path from
  `packages/civic-integrity/src/testimony` to measures, emission, reward, Exchange,
  or coin logic (see `tools/architectural-linter/src/skyrey-constitution.ts`
  P10.1 rules).

### Intake model

- Intake occurs **only** through **registered human-rights documentation
  partners** using informed consent and do-no-harm practice.
- SunRey operates **no** public testimony intake form, witness accounts, or
  witness-facing application in this capability.

### Pipeline (later prompts)

| Stage | Prompt | Role |
| --- | --- | --- |
| Partner encryption | P10.3 | Plaintext encrypted at partner; data key never held whole by SunRey |
| 3-of-5 custody | P10.4 | Shamir shares across five custodians; SunRey holds at most one share |
| Hash-only anchor | P10.2 | `EvidenceAnchor` carries commitment digest and public metadata only |
| Custodian quorum aggregation | P10.6 | Shares recombined only inside custodian quorum logic; `TestimonyPlaintext` consumed only in `src/testimony/aggregation` |
| DP k-threshold release | P10.7 | Aggregates pass verification gate; lifetime DP budget (`SkyReyDpBudgetLedger`) |

### Custody rules

- At least **three jurisdictions** among custodians.
- **SunRey holds at most one** key share.
- **No single jurisdiction** holds as many shares as the reconstruction threshold (3).
- Custodian sets are **versioned** and **anchored** on chain (`custodianSetId`,
  `custodianSetVersion`).

### On-chain and public data

Public and anchored artefacts carry **only**:

- `commitmentDigest` (domain-separated hash; no testimony plaintext or derivative)
- `partnerId`
- `custodianSetId` and `custodianSetVersion`
- `monthBucket` (canonical UTC `YYYY-MM`)

They must **never** carry names, contact details, precise location finer than
first-level administrative region (ISO 3166-2), device identifiers, IP
addresses, free text, or anything about a victim or alleged perpetrator as a
person.

### Switched off in Wave 10

- `TESTIMONY_VAULT_ENABLED` in `packages/civic-integrity/src/testimony` is
  `false` as const (not a `LIVE_*` flag; not environment-driven), analogous to
  `PUBLICATION_ENABLED` in `src/measures/board/types.ts`.
- Live capability `skyrey-testimony-vault` remains `LICENSE_REQUIRED` with
  `licenseReference: null` and **no** activatable adapters in this wave.
- Simulation uses fixture partners and custodians only; tests do not perform
  network I/O.

### Activation prerequisites (Wave 11 / P10.10 — not satisfied on `main`)

Production enablement would require, at minimum:

1. A recorded **licence reference** on the live capability.
2. **Signed partner agreements** with registered documentation partners.
3. **Five independent custodians** under contract in compliant jurisdictions.
4. An independent **cryptography audit** of Shamir renewal, envelopes, and anchor bindings.
5. **Counsel review** (`legalReviewState` may not move to `CONFIRMED_BY_COUNSEL` without human sign-off).

None of these exist today. Enabling the vault in production requires the Wave 11
automated capability activation (ADR-0059) once a licence reference is recorded — not a runtime flag flip.

### Retention defaults (`RESEARCH_REQUIRED`)

| Parameter | Default | Review |
| --- | --- | --- |
| Sealed package + share retention | 10 years from month bucket end | `RESEARCH_REQUIRED` |
| Witness withdrawal custodian deadline | 30 days | `RESEARCH_REQUIRED` |
| Partner retention hold maximum | 365 days | `RESEARCH_REQUIRED` |
| Aggregate suppression *k* | 5 | `RESEARCH_REQUIRED` |
| Shamir threshold / total | 3 / 5 | `RESEARCH_REQUIRED` |

Evidence Vault rows store **digests only** for protocol lifetime. Published aggregate DP releases are immutable; withdrawal cannot recall a published aggregate.

Whether any hold type other than partner retention extension is lawful: `RESEARCH_REQUIRED` (not implemented).

**Deletion:** completes when **n − t + 1 = 3** `ShareDestructionAttestation` records exist; the sealed package is removed and a `TestimonyTombstoneV1` is anchored. On-chain commitments remain (salted hashes).

## Threat model

See `docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md`
and register `docs/architecture/threat-models/skyrey-threat-register.json`
(adversaries **T1**–**T10** with controls and CI-verified tests).

## Residual risks (explicit)

- A **partner compromised before encryption** sees plaintext testimony; the vault
  cannot retroactively protect data the partner already observed.
- **Network observers** may see partner upload timing and volume even when payloads
  are encrypted (mitigated in design by month buckets and minimal metadata; full
  traffic hiding is out of scope for Wave 10).
- **Coerced witnesses** may withdraw consent or confirm false accounts outside
  protocol visibility; on-chain commitments cannot prevent offline coercion.

## Consequences

- Cryptographic primitives stay in `packages/security`; protocol logic in
  `packages/civic-integrity/src/testimony`.
- No new transaction types beyond existing `EvidenceAnchor` family unless a
  later ADR approves one.
- No testimony plaintext in logs, models, APIs, measures, or coin paths.