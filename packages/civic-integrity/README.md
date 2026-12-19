# Civic Integrity Protocol (CIP)

Wave 0 domain contracts for verifying public institutional records. SkyRey Coin
rewards verification work; amounts are **score-blind** and never derived from
civic measures or lenses.

Canonical owner: `packages/civic-integrity`. Protocol-native SkyRey metadata
extends `packages/sunrey-chain` native-assets in later waves. Trading extends
`packages/sunrey-exchange`.

## CI-enforced invariants

| Rule ID | Invariant | Linter rule |
| --- | --- | --- |
| I1 | Score-blind economics and instruments | `cip-i1-score-blindness-import`, `cip-i1-score-blindness-instrument-field` |
| I2 | Institution subjects only; no political fields | `cip-i2-political-field-denylist`, `cip-i2-subject-kind` |
| I3 | Identity unlinkable from ballots/rewards | `cip-i3-identity-ballot-unlinkability` |
| I5 | Gate isolation | `cip-i5-gate-decision-constructor`, `cip-i5-claim-engine-gate-import` |
| I6 | Integer quantities in gate/emission/settlement/clearing/reward paths | `cip-i6-no-float-or-random` |
| — | ADR-0053 reserved paths | `cip-adr-0053-reserved-path` |
| — | No native-asset count cap | `cip-no-native-asset-count-cap` |

Guards live in `tools/architectural-linter/src/skyrey-constitution.ts` and run
under `npm run lint:architecture`. Tests:
`tools/architectural-linter/src/skyrey-constitution.test.ts`.

## Layout

- `src/graph/` — institution subject kinds and political-field denylist
- `src/measures/` — Wave 0 placeholder (must not be imported by Exchange or native-asset code)
- `src/gate/` — sole owner of `GateDecision` construction
- `src/claim-engine/` — proposals only; does not import `src/gate/`
- `src/emission/`, `src/reward/` — SkyRey scheduling placeholders (Wave 0)

## Regulatory posture

`legalReviewState: RESEARCH_REQUIRED` for jurisdictional activation. SkyRey
mainnet issuance and real-money trading capabilities are `LICENSE_REQUIRED`
and inactive in `packages/config/src/live-capabilities.ts`.