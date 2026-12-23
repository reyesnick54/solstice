# ADR-0056 — SkyRey measures and lens plurality

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** PARTIAL (Wave 8 testnet fixtures)  
**`legalReviewState`:** RESEARCH_REQUIRED

## Context

Wave 8 adds CIP layer **L4 Measures** (Commitment–Conduct Gap). `src/layers.ts` retains
`L4_APPEND_LOG` and adds `L4_MEASURES`; ADR-0053 section 3 names L4 Measures — both entries
are intentional until a later ADR reconciles naming.

## Invariants

- **I1:** No emission, reward, fee, bond, price, or listing may reference measure or lens output.
- **I2:** Subjects remain public institutions only.
- **I4:** Measures are domain-level; no composite ranking across subjects.
- **I6:** Board decisions, lens versions, and results are append-only and replayable as-of.

## Commitment–conduct gap

Per commitment \(g_c \in [0,1]\) (0 = fully met), estimators `BAYES_C2G_V1` and
`BOOTSTRAP_C2G_V1` in `packages/civic-integrity/src/measures/c2g.ts`. Domain aggregation in
`src/measures/domain.ts` with coverage \(\kappa\) and threshold `kappa_min`.

## Evidence weights (board table)

| State | Default testnet weight (Q32) |
| --- | --- |
| CORROBORATED | 1.00 |
| SOURCE_ATTESTED | 0.70 |
| SCHEMA_VALID | 0.30 |
| HELD | 0.00 |

## Lens plurality (A10)

Lenses are hash-pinned methods plus parameters, approved by the methodology board. No domain is
published until at least two **independent** approved lenses cover it (distinct estimator or
evidence-weights decision). Disagreement is always shown; there is no consensus, average, or blend.

## Board

`MethodologyBoardRegistry` (`src/measures/board.ts`): Ed25519 members (`SUITE_SUNREY_ED25519_V1`),
genesis two-operator pattern (`src/verification/identity.ts`), quorum default 3-of-5 with at least
one non-SunRey member in quorum.

## Risks

Board capture, method gaming, sparse evidence on testnet (verification gate blocks live
corroboration); development keys only; no counsel review.