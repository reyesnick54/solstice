# SkyRey Wave 8 — Civic measures (L4) exit report

**Legal review state:** `RESEARCH_REQUIRED`  
**Publication:** `PUBLICATION_ENABLED = false` (board/operator decision after Wave 9)

Wave 8 adds domain-level Commitment–Conduct Gap (C2G) measures with plural
independent lenses. Coin paths remain score-blind (CIP I1); see firewall evidence
below.

## C2G (as implemented)

| Component | Path |
| --- | --- |
| Bayesian estimator (draw-based) | `packages/civic-integrity/src/measures/c2g/bayes-v1.ts` |
| Commitment rows / coverage | `packages/civic-integrity/src/measures/c2g/commitment-rows.ts` |
| Domain roll-up / comparisons | `packages/civic-integrity/src/measures/run.ts` |
| Fixed-point helpers | `packages/civic-integrity/src/verification/fixed.ts`, `src/measures/common.ts` |

Gap outputs use P5/P50/P95 on Q32.32 draws; below publication thresholds the state
is `INSUFFICIENT_EVIDENCE` with no gap figures.

## Testnet board decisions (development keys)

Evidence weights (fixture `APPROVE_EVIDENCE_WEIGHTS`): CORROBORATED 1.00,
SOURCE_ATTESTED 0.70, SCHEMA_VALID 0.30, HELD 0.00 (Q32).

Fixture domains: `PUBLIC_FINANCE`, `TRANSPARENCY`, `STATISTICS`
(`src/measures/domains.ts`).

## Lenses (fixture)

| Lens ID | Estimator | Notes |
| --- | --- | --- |
| `cip.lens.c2g.bayes@1` | `BAYES_C2G_V1` | Standard fixture weights; TEST draw count in tests |
| `cip.lens.c2g.strict@1` | `BOOTSTRAP_C2G_V1` | CORROBORATED-only weights (planned bootstrap path) |

Specifications: `src/measures/lens/fixture-board.ts`, registry in `src/measures/lens/board.ts`.

## Firewall evidence (P8.10)

| Layer | Location |
| --- | --- |
| Import ban + transitive graph | `tools/architectural-linter/src/skyrey-constitution.ts` (`isScoreBlindnessPath`, `lintScoreBlindTransitiveMeasuresImports`) |
| Metamorphic consensus harness | `packages/sunrey-chain/src/skyrey/emission/consensus-metamorphic.ts`, `tests/cip-invariant-i1-no-measure-to-money.test.ts`, `packages/civic-integrity/tests/wave8-score-firewall.test.ts` |
| ADR | `docs/architecture/adr/ADR-0056-skyrey-measures-and-lens-plurality.md` |

## Known limits

- Testnet verification gate still blocks `skyrey.verification.params.testnet.v2`; measures
  rest on `SOURCE_ATTESTED` / `SCHEMA_VALID` evidence in fixtures, not live corroboration.
- Methodology board uses development keys; no counsel review.
- Full observation pipeline, persistence read models, and production draw counts are
  incremental follow-ups on this Wave 8 foundation.