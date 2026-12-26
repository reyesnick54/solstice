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
| **L4** | Commitment–Conduct Gap measures (plural lenses, intervals, coverage) |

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
| I3 | Identity unlinkable from ballots/rewards | `cip-i3-identity-ballot-unlinkability` |
| I5 | Gate isolation | `cip-i5-gate-decision-constructor`, `cip-i5-claim-engine-gate-import` |
| I6 | Integer quantities in gate/emission/settlement/clearing/reward paths | `cip-i6-no-float-or-random` |
| — | ADR-0053 reserved paths | `cip-adr-0053-reserved-path` |
| — | No native-asset count cap | `cip-no-native-asset-count-cap` |
| — | Package import boundaries | `tools/architectural-linter/src/civic-integrity-guards.ts` |

`skyrey-constitution.ts` and `civic-integrity-guards.ts` both run under
`npm run lint:architecture`.

## Wave 10 testimony vault (simulation, switched off)

- `src/testimony/` — threshold testimony vault (`@solstice/civic-integrity/testimony`); retention, crypto-shredding, withdrawals, and DP aggregate releases (ADR-0058)
- **Disabled** outside `SIMULATION` with a simulation fixture caller; `assertTestimonyVaultUsable` gates every public entrypoint
- Capability `skyrey-testimony-vault` remains `LICENSE_REQUIRED`; `TESTIMONY_VAULT_ENABLED = false`, `TESTIMONY_VAULT_SIMULATION_ONLY = true`
- Published aggregate releases cannot be recalled after witness withdrawal
- Exit report: `docs/architecture/SKYREY_WAVE10_TESTIMONY_VAULT.md`
- Tests: `tests/wave10-audit-trail.test.ts`, `tests/wave10-disabled-path.test.ts`, `tests/wave10-entrypoint-gate.test.ts`

## Wave 11 assurance (hardening, audit and activation gates)

One owner per concern; nothing here activates anything. Index: `src/assurance/index.ts`.

| Prompt | What | Where |
| --- | --- | --- |
| P11.1 | Threat register across L0–L8, checked by CI | `docs/architecture/threat-models/skyrey-threat-register.json`, `SKYREY_CIP_THREAT_MODEL.md`, `npm run check:skyrey-threats` |
| P11.2 | Civic fuzz targets, differential corpus, regressions | `src/assurance/fuzz/`, `tests/assurance/corpus/skyrey/`, `npm run test:fuzz-smoke` |
| P11.3 | Formal models (CIVIC_CLAIM_STATUS, SKYREY_EMISSION, SCORE_BLINDNESS_I1, TESTIMONY_QUORUM) | the SunRey Chain formal registry; `docs/assurance/skyrey-formal-models.md` |
| P11.4 | Performance suite | `src/assurance/performance.ts`, `npm run sunrey-bench -- skyrey --profile PERF_SMOKE` |
| P11.5 | Disaster recovery and reanchoring | `src/assurance/recovery.ts`, `reanchor.ts`, `npm run skyrey:dr-drill`, `docs/runbooks/SKYREY_CIVIC_DISASTER_RECOVERY.md` |
| P11.6 | Go/no-go metrics (NO_GO until real evidence exists) | `src/assurance/go-no-go-metrics.ts`, `go-no-go.ts`, `npm run skyrey:go-no-go` |
| P11.7 | Capability activation, now automated (ADR-0059 replaced the multi-approval machine) | `packages/config/src/automated-activation.ts` |
| P11.8 | Counsel evidence packs | `src/assurance/counsel-pack.ts`, `docs/assurance/counsel-packs/<topic>/` |
| P11.9 | Audit package and findings tracker | `src/assurance/audit-package.ts`, `findings.ts`, `docs/assurance/skyrey-audit-package/`, `docs/assurance/skyrey-findings.json` |
| P11.10 | Qualification | `npm run skyrey:qualify`, `docs/architecture/SKYREY_COMPLETION_REPORT.md` |

## Wave 9 API platform

- `src/api/` — transport-free Wave 9 handlers, envelope, event log, representative signing (`@solstice/civic-integrity/api`); score-blind (may not import `src/measures`)
- `src/integrity-read/` — Integrity API read handlers, as-of export, simulation event-log fixture
- `src/verifiers/` — independent verifiers (`@solstice/civic-integrity/verifiers`) and the `sunrey-verify` CLI in `bin/`
- Specs: `api/sunrey-integrity-v1.openapi.yaml`, `api/sunrey-verification-v1.openapi.yaml`, `api/sunrey-civic-events-v1.asyncapi.yaml`
- Exit report: `docs/architecture/SKYREY_WAVE9_API_PLATFORM.md`, ADR-0057
- Conformance: `npm run conformance:civic-api`

## Layout

- `src/graph/` — institution subject kinds and political-field denylist
- `src/measures/` — L4 C2G, methodology board, lenses (`docs/architecture/SKYREY_WAVE8_MEASURES.md`, ADR-0056); must not be imported by Exchange or native-asset code
- `src/gate/` — sole owner of `GateDecision` construction
- `src/claim-engine/` — proposals only; does not import `src/gate/`
- `src/emission/`, `src/reward/` — SkyRey scheduling placeholders (Wave 0)
- `invariants.ts`, `layers.ts`, `subjects.ts`, `legal-review.ts`, `wave.ts` — documented L1–L4 and I1–I7 contracts

## Regulatory posture

`legalReviewState: RESEARCH_REQUIRED` for jurisdictional activation. Nothing in
this package is `CONFIRMED_BY_COUNSEL`. SkyRey mainnet issuance and real-money
trading capabilities are `LICENSE_REQUIRED` and inactive in
`packages/config/src/live-capabilities.ts`.

## Wave 11 assurance

- `src/assurance/` — qualification digests, go/no-go, counsel packs, audit package manifest, capability lock proof
- `npm run skyrey:qualify` — smoke qualification orchestrator (extended: `npm run skyrey:qualify:extended`)
- Exit report: [SKYREY_COMPLETION_REPORT.md](../../docs/architecture/SKYREY_COMPLETION_REPORT.md)

## Must never contain

- Chain state, ledger journals, Compliance Kernel, or Execution Authority
- Network, disk, or database access
- Member political opinion, vote, party, affiliation, or belief fields