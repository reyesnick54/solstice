# Civic Integrity Protocol (CIP)

Wave 0 domain contracts for verifying public institutional records. SkyRey Coin
rewards verification work; amounts are **score-blind** and never derived from
civic measures or lenses.

Canonical owner: `packages/civic-integrity`. Protocol-native SkyRey metadata
extends `packages/sunrey-chain` native-assets in later waves. Trading extends
`packages/sunrey-exchange`.

## Layers (L1–L4)

| Layer | Role |
| --- | --- |
| **L1** | Institutional subject taxonomy and public-record claim ontology |
| **L2** | Verification proposals (AI may propose only; cannot change claim status) |
| **L3** | Verification gate rules (sole authority to change claim status) |
| **L4** | Append-only, date-reproducible event projections |

## Binding invariants (I1–I7)

- **I1** — No coin amount, emission, reward, fee, price, or listed instrument may be computed from or reference any civic score, measure, or lens output.
- **I2** — Subjects are public institutions (`PUBLIC_AUTHORITY`, `INSTITUTION`, `JURISDICTION`), never people.
- **I3** — Nothing may store or derive a link between a person's identity and their verification ballots or rewards.
- **I4** — No SunRey composite ranking of any country or institution.
- **I5** — AI only proposes; only the verification gate may change a claim's status.
- **I6** — Everything is append-only and reproducible as of any date.
- **I7** — Every subject has a right of reply processed by the same gate.

## CI-enforced guards

| Rule ID | Invariant | Linter rule |
| --- | --- | --- |
| I1 | Score-blind economics and instruments | `cip-i1-score-blindness-import`, `cip-i1-score-blindness-instrument-field` |
| I2 | Institution subjects only; no political fields | `cip-i2-political-field-denylist`, `cip-i2-subject-kind` |
| I3 | Identity unlinkable from ballots/rewards | `cip-i3-identity-ballot-unlinkability`, `cip-i3-privacy-plane-identity-link` |
| I5 | Gate isolation | `cip-i5-gate-decision-constructor`, `cip-i5-claim-engine-gate-import` |
| I6 | Integer quantities in gate/emission/settlement/clearing/reward paths | `cip-i6-no-float-or-random` |
| — | ADR-0053 reserved paths | `cip-adr-0053-reserved-path` |
| — | No native-asset count cap | `cip-no-native-asset-count-cap` |
| — | Package import boundaries | `tools/architectural-linter/src/civic-integrity-guards.ts` |

`skyrey-constitution.ts` and `civic-integrity-guards.ts` both run under
`npm run lint:architecture`.

## Wave 7 privacy plane

Blind BBS credentials, blind RSA vouchers, ephemeral viewpoints, digest-only revocation, DP budget,
hybrid PQ settlement profile, and linkability games live under `src/privacy/`. See
`docs/architecture/SKYREY_WAVE7_PRIVACY.md` and `docs/security/skyrey-wave7-crypto-audit/`.

## Layout

- `src/privacy/` — Wave 7 privacy plane (credentials, vouchers, linkability)
- `src/graph/` — institution subject kinds and political-field denylist
- `src/measures/` — Wave 0 placeholder (must not be imported by Exchange or native-asset code)
- `src/gate/` — sole owner of `GateDecision` construction
- `src/claim-engine/` — proposals only; does not import `src/gate/`
- `src/emission/`, `src/reward/` — SkyRey scheduling placeholders (Wave 0)
- `invariants.ts`, `layers.ts`, `subjects.ts`, `legal-review.ts`, `wave.ts` — documented L1–L4 and I1–I7 contracts

## Regulatory posture

`legalReviewState: RESEARCH_REQUIRED` for jurisdictional activation. Nothing in
this package is `CONFIRMED_BY_COUNSEL`. SkyRey mainnet issuance and real-money
trading capabilities are `LICENSE_REQUIRED` and inactive in
`packages/config/src/live-capabilities.ts`.

## Must never contain

- Chain state, ledger journals, Compliance Kernel, or Execution Authority
- Network, disk, or database access
- Member political opinion, vote, party, affiliation, or belief fields