# ADR-0056 — SkyRey Wave 8 measures and Lens Plurality Protocol

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** PARTIAL (P8.1 methodology board and domain governance only)  
**Affected subsystem:** `packages/civic-integrity/src/measures`  
**Depends on:** ADR-0053, ADR-0054, ADR-0055  
**`legalReviewState`:** RESEARCH_REQUIRED

## Context

Wave 8 introduces CIP layer **L4 Measures**: read-only descriptions of how far a
public institution's recorded conduct falls short of its own recorded commitments,
one **policy domain** at a time, always with uncertainty intervals and coverage.
No coin amount, listing, or reward may reference measure or lens outputs (I1).
Subjects remain public institutions only (I2). There is no composite ranking
across subjects or domains (I4). Every published figure must replay bit-for-bit at
its as-of date (I6).

ADR-0053 §2 names L4 **Measures**. Wave 0 code used the identifier `L4_APPEND_LOG`
in `src/layers.ts` for append-only projections; **`L4_MEASURES`** is recorded
separately in `CIP_L4_MEASURES_DESCRIPTOR` without renaming the legacy entry.

## L4 scope and invariants

| Invariant | Requirement for measures |
| --- | --- |
| **I1** | Measures and lenses never feed coin emission, rewards, fees, bonds, prices, or Exchange instruments. |
| **I2** | Each measure is scoped to one institutional **subject**; domains are areas of public administration, never parties or candidates. |
| **I4** | No aggregation across subjects, no sorting or ranking of institutions, no single composite number per subject across domains. A named **lens** may aggregate across domains only when its approved spec says so, and outputs are labelled as that lens's view—not protocol truth. |
| **I6** | Governance inputs (domains, weights, thresholds, lenses) are anchored, quorum-signed board decisions resolvable **as-of** any instant. |

Measure code must not change claim status, construct `GateDecision`, or write the CEG
(I5). `src/measures` must not be imported by `src/gate`, `src/verification`,
`src/privacy`, `src/claim-engine`, `src/emission`, `src/reward`, chain, Exchange,
or custody paths.

## Commitment–Conduct Gap (C2G)

The **Commitment–Conduct Gap** compares, for one institutional subject **S** and one
policy domain **D** at canonical as-of instant **t**:

1. **Commitment set** — commitments **c** with `subjectNodeId = S` and
   `domainOf(c, t) = D` from anchored `ASSIGN_COMMITMENT_DOMAIN` decisions.
2. **Target** — integer `T_c = targetValueMinor` from `CegCommitmentNode` in the
   commitment unit (never floating-point).
3. **Realized conduct** — quantity `R_c` derived from corroborated claims and
   conduct events linked through `CONCERNS` edges and gate outcomes, using only
   evidence classes admitted at **t** (P8.4/P8.5 computation).
4. **Per-commitment shortfall** — `s_c = max(0, T_c - R_c)` in minor units;
   fulfilment beyond target does not reduce other commitments.
5. **Weighted sum** — each unit of shortfall inherits weights `w_e` from the
   board's evidence-weight table (below) for the evidence class of the supporting
   gate/board-backed facts.
6. **Domain gap distribution** — the lens's approved method maps weighted shortfalls
   to a posterior over the domain gap with reported **P5**, **P50**, and **P95**,
   plus **coverage** (share of commitment mass with sufficient evidence). Below the
   board's coverage threshold, publish **insufficient evidence** and **no gap number**.

C2G is **not** a score, index, rating, or grade; published fields use **gap**,
**interval**, and **coverage** only.

## Evidence-weight table (P8.2)

Approved by `APPROVE_EVIDENCE_WEIGHTS` (`cip.measure.evidence_weights.v1`).
Weights are **parts per million** (`weightPpm`) of the unit evidence weight; integers only.

| `evidenceClassId` | `weightPpm` | Meaning |
| --- | --- | --- |
| `CORROBORATED` | `1048576` (Q32 `1.0`) | Gate-settled corroboration on conduct linked to the commitment |
| `SOURCE_ATTESTED` | Q32 `0.7` | L0 admitted source with integrity attestation |
| `SCHEMA_VALID` | Q32 `0.3` | Schema-valid but not corroborated |
| `HELD` | `0` | Held or insufficient evidence mass |

## Lens Plurality Protocol (A10)

- A **lens** is a hash-pinned measurement method plus parameters
  (`methodDigest`, `parametersDigest`) registered in `APPROVE_LENS_VERSION`.
- A policy domain is **not published** until at least **two** independent approved
  lenses cover it.
- When lenses disagree, every consumer surface shows each lens's gap and interval
  **side by side**. There is **no** consensus value, arithmetic mean, or blend
  across lenses.
- `SET_DEFAULT_LENS` names a default view for UX only; it does not override other
  lenses or imply protocol preference.
- `RETIRE_LENS_VERSION` and superseding decisions preserve historical replay at
  prior as-of instants (I6).

## Methodology board

The **MethodologyBoardRegistry** is append-only.

| Rule | Detail |
| --- | --- |
| Members | Ed25519 public keys under `SUITE_SUNREY_ED25519_V1` (`packages/security`), plus display name and employing **organisation** (never political affiliation). |
| Independence | Each member records `isSunReyStaff`; every quorum must include at least `minNonSunReySigners` (default **1**) non–SunRey approver. |
| Genesis | Initial member set approved by **two distinct operators**, same pattern as `VerifierIssuerRegistry` in `src/verification/identity.ts`. |
| Changes | After genesis, `ADD_MEMBER` / `REMOVE_MEMBER` are `BoardDecision` kinds. |
| Quorum | **k** of **n** members active at `decidedAt`, excluding recusals (testnet default **3 of 5**). Signatures from inactive or removed members are rejected. |
| Decisions | Schema `cip.board_decision.v1`; digest domain `sunrey/civic/board_decision/v1`. Kinds include taxonomy, domains, weights, thresholds, lenses, errata. Corrections supersede; nothing is edited in place. |
| Anchoring | Batches use EvidenceAnchor schema `sunrey.civic_integrity.board_decisions.v1` and registered civic evidence anchor authority (F1; see `src/evidence/anchor.ts` and `docs/architecture/SKYREY_AUTHORITY_KEYS.md`). |
| Dissent | Dissent text is sealed in the Evidence Vault; decisions carry `dissentDigest` and member signatures. |
| Resolution | `activeDecisions(kind, asOf)` and `domainOf(commitmentId, asOf)` rebuild past governance state (I6). |

Domain taxonomy (`cip.measure.domain_taxonomy.v1`) labels are checked against
`src/graph/denylist.ts` and `CIVIC_DOMAIN_TAXONOMY_POLITICAL_TERMS`.

Publication remains gated by `PUBLICATION_ENABLED` in `src/measures/board/types.ts` (false until P8.7).

## Residual risks

| Risk | Mitigation |
| --- | --- |
| Board capture | Quorum requires external member; decisions anchored and public; dissent preserved in vault. |
| Method gaming | Lenses are plural and disagreement is shown; weights and methods require board approval. |
| Sparse evidence | Coverage threshold suppresses point gaps; intervals widen with sparse inputs (P8.4/P8.5). |

## References

- `packages/civic-integrity/src/measures/board/`
- `packages/civic-integrity/src/measures/lens/`
- `packages/civic-integrity/src/graph/query.ts`
- `docs/architecture/SKYREY_SCORE_BLINDNESS.md`