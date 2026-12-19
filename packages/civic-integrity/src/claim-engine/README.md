# Claim engine boundary (CIP Wave 0)

The claim engine **proposes** institutional civic claims. Under invariant **I5**, only the
verification gate may change a claim's status after intake.

## Module boundary

- Code under `src/claim-engine/` MUST NOT import from `src/gate/` (directly or via deep paths).
- Status changes MUST go through `applyTransition` in `src/status/transitions.ts`.
- Transitions leaving `UNDER_VERIFICATION` or `CHALLENGED` REQUIRE a `GateDecision`, which is
  constructible only inside `src/gate/`.
- Rebuttals (I7) may move a claim to `CHALLENGED` through non-gated intake transitions; resolving
  `CHALLENGED` is gate-only.

Architectural enforcement: `tools/architectural-linter` rules `cip-i5-claim-engine-gate-import` and `cip-i5-gate-decision-constructor` in `skyrey-constitution.ts` (P0.8).