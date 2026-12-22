# SkyRey Wave 5 — Claim Engine (CIP L2) and due process

**Status:** engineering simulation (fixture model only)  
**`legalReviewState`:** `RESEARCH_REQUIRED`  
**Live connectors / models:** inactive (`LICENSE_REQUIRED`).

## Scope

Wave 5 implements **L2 Claim Engine** proposals, abstentions, human-review tasks, institutional
rebuttals, and bonded-challenge metadata. It **does not** assign verifiers, cast ballots, bridge
outcomes, issue gate decisions, compute measures/lenses, or pay rewards (Wave 6+).

| Layer | Owner | Wave 5 |
| --- | --- | --- |
| **L2** Claim Engine | `packages/civic-integrity/src/claim-engine/` | Extraction → screening → calibration → intake |
| **L0/L1** Evidence | `packages/civic-integrity/src/sources/`, `src/evidence/`, `src/graph/` | Wave 4 synthetic replay inputs |
| **L5** Anchoring | `EvidenceAnchor` tx family (`packages/sunrey-chain/rust/crates/execution`) | Civic schema requires registered anchor authority (F1) |
| **AI** | `packages/ai-runtime` (`prompt-boundary.ts`) | Untrusted source text separated from policy in tests/demo |
| **Models** | `packages/model-registry` + fixture release `cip.fixture-model.skyrey-wave5.v1` | Deterministic fixture model only in-package |

## Pipeline

1. **Extraction / entailment (fixture model)** — `fixture-model.ts` emits structured `CivicClaimProposalBodyV1` values with byte-exact citation spans or explicit abstain/none outcomes.
2. **Fact vs view screening** — `FACT` and `VIEW` may enter calibration; `VALUE` is recorded as an attributed stance only (`proposalEligibleForVerificationIntake` rejects `VALUE` and uncited bodies).
3. **Span entailment (Algorithm A3, P5.2)** — `span-entailment.ts`: each citation must quote original snapshot bytes exactly, never split a UTF-8 code point, and point at a snapshot that is anchored (its Merkle inclusion proof verifies against an anchored batch root, see `evidence-port.ts`) and not quarantined. Every number, date and instrument code in the assertion must appear in a cited span after the `cip.normalizer.figures.v1` normalizer (Arabic-Indic and Eastern Arabic digits; English and Greek month names). Reason codes: `NO_CITATION`, `SPAN_OUT_OF_RANGE`, `SPAN_NOT_EXACT`, `SPLIT_CODEPOINT`, `SNAPSHOT_NOT_ANCHORED`, `SNAPSHOT_QUARANTINED`, `VALUE_NOT_IN_SPAN`, `TRANSLATION_CITED`. Shared vectors: `tests/vectors/span-entailment/`.
3b. **Calibration (Algorithm A3, P5.3)** — `isotonic.ts`: pool-adjacent-violators isotonic tables in Q32.32, fitted per (model release, claim kind, language), versioned and content-addressed, with per-kind thresholds (`cip.abstention_thresholds.v1`). Calibrated ≥ tau proposes. Below tau the claim is ABSTAINED with `BELOW_THRESHOLD` and sent to the human review queue. No table means ABSTAINED with `NO_CALIBRATION`. Until governed gold sets exist, tables are fitted from a labelled fixture set behind `CipScoredCalibrationSetPort` (`fixture: true`).
4. **Model controls / kill switch** — `model-controls.ts` (`ACTIVE`, `SUSPENDED`, `KILL_SWITCH`). Fails closed: an unregistered release counts as `SUSPENDED`, and `KILL_SWITCH` is terminal. The engine checks the release named in each proposal body. A `ClaimEngine` built without an evidence port or calibration registry never proposes.
5. **Intake transitions (I5)** — `intake.ts` calls `applyTransition` for `PROPOSED → UNDER_VERIFICATION`, `ABSTAINED`, and rebuttal `CORROBORATED → CHALLENGED` only.
6. **Human review queue** — borderline confidence tasks in `review-queue.ts` (no status change).
7. **Right of reply (I7)** — `rebuttal.ts` seals `cip.rebuttal_anchor.v1` digests; intake moves to `CHALLENGED` without gate imports.
8. **Bonded challenges** — `challenge.ts` records bond digests (minimum 1 SKY minor unit); no settlement in Wave 5.
9. **Anchoring** — claim/evidence batch roots continue to use `EvidenceAnchor` with civic schema authority registry (`civic_evidence_anchor.rs`).

## Claim taxonomy

| Kind | Verification intake | Notes |
| --- | --- | --- |
| `FACT` | Allowed when cited + calibrated | Factual institutional conduct |
| `VIEW` | Allowed when cited + calibrated | Interpretive/public framing |
| `VALUE` | **Never** | Attributed stance only |

Citations must be `CANONICAL_BYTE_SPAN` snapshot spans (`sources/citation.ts`). Translation records and quarantined snapshots are rejected.

## Threat model (simulation)

| Threat | Mitigation |
| --- | --- |
| Prompt injection in source text | `ai-runtime` prompt boundaries; fixture `prompt_injection` → `NO_OUTPUT` |
| Fabricated citations | Span validation + snapshot digest checks; ineligible proposals rejected |
| Model drift | Versioned fixture release + P5.6 error-rate report |
| Spam challenges | Minimum bond + digest-only recording (settlement in Wave 6) |
| Engine overstep (I5) | No `src/gate` import; linter `cip-i5-claim-engine-gate-import` and `cip-i5-claim-engine-status-mutation`; isolation tests |

## Wave 6 boundary

Wave 6 owns **PoBV gate decisions**, verifier assignment, ballots, bridging, and status transitions out of `UNDER_VERIFICATION` / `CHALLENGED`. Wave 5 code must not construct `GateDecision` or import `src/gate/`.

## Demos and tests

- `npm run demo:civic-claims` — offline Wave 5 walkthrough on Wave 4 fixtures.
- `packages/civic-integrity/src/claim-engine/isolation.test.ts` — intake-only proofs.
- `packages/civic-integrity/tests/wave5-claim-engine-e2e.test.ts` — pipeline + bonds.
- `packages/civic-integrity/tests/wave5-a3-entailment-calibration.test.ts` — span-entailment vectors, single-byte property test, isotonic reference vector, monotonicity and order independence, threshold edges, fail-closed engine paths.
- `cargo test skyrey_wave5_civic_claims skyrey_anchor_without_registered_authority` — anchoring guards.