# ADR-0056 — SkyRey measures plane and lens plurality

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** PARTIAL (testnet methodology board and domain taxonomy only; publication and lenses inactive)  
**Affected subsystem:** `packages/civic-integrity/src/measures`, `packages/civic-integrity/src/layers.ts`  
**Depends on:** ADR-0053, ADR-0055  
**`legalReviewState`:** RESEARCH_REQUIRED

## Context

ADR-0053 defines **L4** as the **Measures** layer: commitment–conduct gap with intervals and **plural published lenses**, domain-level only (invariant I1). The Wave 0–7 codebase also uses an internal descriptor `L4_APPEND_LOG` for append-only event projections tied to I6. That name is not the ADR layer label.

Publication of measures remains disabled (`PUBLICATION_ENABLED = false`) until counsel review and operator ceremony complete. This ADR records the governance plane for methodology (board decisions, domain taxonomy, commitment→domain assignment) without activating live publication or Exchange coupling.

## Decision 1 — Layer naming mismatch

| ADR-0053 | Code (`layers.ts`) | Meaning |
| --- | --- | --- |
| L4 Measures | *(new)* `L4_MEASURES` | Domain taxonomy, lenses, thresholds, publication policy |
| *(subsumed by L1/L5 patterns)* | `L4_APPEND_LOG` | Append-only reproducible projections (I6) |

Both entries remain in `CIP_DOMAIN_LAYERS`. `L4_APPEND_LOG` is **not** renamed. `L4_MEASURES` is added as ordinal 5 in the layer descriptor table. Future consolidation may alias names but must not weaken I6 reproducibility.

## Decision 2 — Methodology board

- **MethodologyBoardRegistry** is append-only. Genesis establishes initial members and quorum parameters with **two distinct operator approvers** (same pattern as `VerifierIssuerRegistry` / `recordGenesisCoreList`).
- After genesis, membership changes and methodology policy use **BoardDecision** records (`cip.board_decision.v1`), signed by active members with Ed25519 (`SUITE_SUNREY_ED25519_V1` via `@solstice/security`).
- Quorum is **k-of-n** among participating members, excluding recused members. At least one approving participant must be **non–SunRey staff** (default minimum 1). Testnet default **3 of 5**.
- Decisions carry `effectiveFrom`, optional `supersedes`, and `activeDecisions(kind, asOf)` resolves the current chain.

## Decision 3 — Domain taxonomy and political refusal

- Domain taxonomy documents use schema `cip.measure.domain_taxonomy.v1` and hash domain `sunrey/civic/measure/domain_taxonomy/v1`.
- Approval path: `APPROVE_DOMAIN_TAXONOMY` board decision.
- Domain identifiers and human-readable labels must not carry political party, ideology, or campaign vocabulary (extended denylist in `graph/denylist.ts`). Fixture testnet domains: `PUBLIC_FINANCE`, `TRANSPARENCY`, `STATISTICS`.

## Decision 4 — Commitment domain assignment

- `ASSIGN_COMMITMENT_DOMAIN` maps CEG **commitment** `nodeId` values to approved domain ids.
- Queries `domainOf(commitmentNodeId, asOf)` and `commitmentsInDomain(subjectNodeId, domainId, asOf)` compose board decisions with CEG graph `queryCeg*` APIs (`BINDS` commitment → subject).

## Decision 5 — Anchoring

- Board decision batches anchor through the EvidenceAnchor family with schema `sunrey.civic_integrity.board_decisions.v1` (hashes only, ADR-0053 L5). Deterministic batch roots use the same merkle discipline as civic evidence batches.

## Decision 6 — Lens plurality (placeholders)

Lens-related decision kinds (`APPROVE_LENS_VERSION`, `RETIRE_LENS_VERSION`, `SET_DEFAULT_LENS`) accept minimal placeholder payloads in testnet scaffolding. Multiple lenses may coexist; no single composite ranking (I4). No production lens publication.

## Non-goals

- No `LIVE_*` or production activation flags in this wave.
- No coin amounts, yields, or Exchange listing logic from measure outputs (I1).
- No person-level scores or political opinion storage.

## Consequences

Engineering implements `packages/civic-integrity/src/measures/board.ts` and Wave 8 tests. Operators must run genesis ceremony before testnet methodology changes. Legal review remains `RESEARCH_REQUIRED` for publication and cross-border measure disclosure.