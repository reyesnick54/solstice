# SkyRey Wave 8 — Civic measures (L4) exit report

**Legal review state:** `RESEARCH_REQUIRED`  
**Publication:** `PUBLICATION_ENABLED = false` (board/operator decision after Wave 9)

Wave 8 implements domain-level Commitment–Conduct Gap (C2G) measures with plural
independent lenses on `main` (P8.1 board, P8.7 lens comparison). Coin paths remain
score-blind (CIP I1).

## C2G (as implemented on main)

| Component | Path |
| --- | --- |
| Measure computation | `packages/civic-integrity/src/measures/compute.ts` |
| Lens plurality / disagreement | `packages/civic-integrity/src/measures/compare.ts`, `lens.ts` |
| Methodology board | `packages/civic-integrity/src/measures/board/` |
| Fixed-point / percentiles | `packages/civic-integrity/src/measures/math.ts`, `percentiles.ts`, `fixed-public.ts` |
| Explainability | `packages/civic-integrity/src/measures/explain.ts` |
| Wave 8 fixture graph | `packages/civic-integrity/src/measures/fixtures/wave8-context.ts` |

Gap outputs use P5/P50/P95 on Q32.32 draws; below coverage thresholds the state is
`INSUFFICIENT_EVIDENCE` with no gap figures (I4).

## Firewall evidence (P8.10, this branch)

| Layer | Location |
| --- | --- |
| Score-blind paths + transitive import ban | `tools/architectural-linter/src/skyrey-constitution.ts` |
| Metamorphic harness | `packages/civic-integrity/tests/wave8-score-firewall.test.ts`, `tests/cip-invariant-i1-no-measure-to-money.test.ts` |
| Rust crate guard | `packages/sunrey-chain/rust/crates/native-assets/src/lib.rs` (`i1_native_assets_has_no_civic_measures_dependency`) |
| ADR (measures governance) | `docs/architecture/adr/ADR-0056-skyrey-measures-and-lens-plurality.md` |

## Known limits

- Testnet verification gate still blocks live `CORROBORATED` via `skyrey.verification.params.testnet.v2`; fixtures use status-machine paths.
- P8.4 rectification (24 Dec 2026): `src/measures/c2g.ts` implements both per-commitment estimators. BAYES_C2G_V1 draws each commitment's gap from its posterior (Beta for occurrences; Normal in ratio space with σ = s0·τ/√W for quantities, CEILING inverted) using the P8.3 samplers, and domain figures aggregate draw by draw. BOOTSTRAP_C2G_V1 is the A9 seeded bootstrap. `compute.ts` dispatches on `LensSpec.estimator`, measures only due commitments, and is direction-aware. The two fixture lenses are now independent (different estimator and different evidence-weights decision). The method digest pins `c2g.ts` and the math kernel. Tests: `tests/wave8-c2g.test.ts`.
- P8.10 metamorphic matrix (24 Dec 2026): `tests/cip-invariant-i1-no-measure-to-money.test.ts` runs two measure worlds whose outputs differ and requires byte-identical WISE split, EMIT_EPOCH fingerprint, voucher plans and key ids, the verification gate epoch outcome, and the custody withdrawal gate decision in both.
- Board uses development keys; no counsel review.

Wave 11 closure: [SKYREY_COMPLETION_REPORT.md](./SKYREY_COMPLETION_REPORT.md).