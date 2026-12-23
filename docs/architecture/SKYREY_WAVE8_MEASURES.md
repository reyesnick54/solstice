# SkyRey Wave 8 — measures (CIP L4)

**Legal review state:** `RESEARCH_REQUIRED`. Simulation and testnet only.

| Prompt | What ships | Code |
| --- | --- | --- |
| P8.1 | Policy domain catalog, lens specs, append-only measure board (`APPROVE_LENS_VERSION`, `APPROVE_EVIDENCE_WEIGHTS`), lens plurality without ranking | `packages/civic-integrity/src/measures/` |
| P8.2 | Predicate catalog v2, commitment observations, evidence weights, `evaluateCommitment` | `graph/predicates/catalog.ts`, `src/measures/observations.ts`, `evidence-weight.ts`, `evaluate.ts` |

Measures are read-only: they never mutate claims, graphs, or gate state (I5). No measure or lens output feeds coin amounts (I1).