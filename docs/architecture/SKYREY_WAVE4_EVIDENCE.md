# SkyRey Wave 4 — L0 sources and L1 Civic Evidence Graph

**Status:** engineering simulation (synthetic fixtures only)  
**`legalReviewState`:** `RESEARCH_REQUIRED`  
**Live connectors:** `skyrey-civic-source-connectors` remains `LICENSE_REQUIRED` and inactive.

## Scope

Wave 4 records what **admitted official sources published** and what **public institutions committed to or did** in synthetic fixtures. It does **not** extract claims (Wave 5), change claim status (Wave 6), or compute measures or lenses (Wave 8).

| Layer | Owner | Wave 4 |
| --- | --- | --- |
| **L0** Sources | `packages/civic-integrity/src/sources/` | Registry, simulated fetch, personal-data quarantine |
| **L1** Civic Evidence Graph | `packages/civic-integrity/src/graph/` + `src/evidence/` | Bitemporal CEG nodes/edges, translations, digest |
| **Anchoring (L5)** | `EvidenceAnchor` tx family (`packages/sunrey-chain/rust/crates/execution`) | Batch roots via vault record hash — **no new transaction type** |

## Synthetic fixture families

Three fictional jurisdictions (**Alpina**, **Borealis**, **Coralense**) with gazette, budget, execution report, statistical release, and procurement notice families under `packages/civic-integrity/fixtures/wave4-synthetic/`. Every file is labelled **SYNTHETIC**; tests use the simulated transport only.

Scenarios in the catalog (`src/sources/fixtures.ts`):

- silent revision (Alpina gazette v1 → v2)
- corroborated deletion (Borealis procurement; four validator attestations)
- disputed absence (Alpina budget URL; only two attestations)
- quarantined procurement (planted `PRIVATE_PERSON_PLANT` — never enters CEG)
- multilingual pairs (Alpina EN/FR, Coralense EN/ES translation links)

## Algorithms

### A1 — `cegGraphDigestAsKnown(t)`

Implemented in `packages/civic-integrity/src/evidence/digest.ts`.

1. Include nodes, edges, and translation links where `knowable_at ≤ t` and `recorded_at ≤ t`.
2. Compute domain-separated digests (`sunrey/civic/ceg_node/v1`, `ceg_edge/v1`, `translation_link/v1`).
3. Sort digests lexicographically; fold with sorted hash lists and `sunrey/civic/ceg_graph_root/v1`.

No scores, ranks, or person subjects enter the digest (I1, I2).

### A2 — Rebuild from anchors

Implemented in `packages/civic-integrity/src/evidence/rebuild.ts`.

Durable inputs only:

1. **Snapshot store** — content-addressed bytes (`sunrey/civic/snapshot_content/v1`).
2. **Anchored batches** — Merkle roots + Evidence Vault `recordSha256` for `sunrey.civic_integrity.evidence_batch.v1`.
3. **Evidence Vault** — append-only chain including materialized `cip.ceg.materialized_*` rows.

Replay verifies batch roots, rehydrates CEG nodes/edges, and recomputes A1 digests identically at each checkpoint.

## Anchoring through `EvidenceAnchor`

Chain execution path: `packages/sunrey-chain/rust/crates/execution/src/lib.rs` `apply_evidence_anchor` (namespaced `NS_EVIDENCE` key = vault record hash). Payload codec: `packages/sunrey-chain/rust/crates/protocol/src/transaction.rs` `EvidenceAnchorPayload`.

TypeScript civic anchor metadata: `packages/civic-integrity/src/evidence/anchor.ts`.

## Personal data handling

Snapshots pass `packages/provider-sdk` untrusted limits and SSRF host guards on synthetic URLs. `scanSnapshotForPrivatePersonData` quarantines planted private-person fixtures; quarantined snapshots are sealed in the vault but **never** materialized as CEG evidence nodes.

## Threat model (simulation)

| Threat | Mitigation |
| --- | --- |
| Fake sources | L0 admission registry; no fetch without admitted `sourceId` |
| Compromised fetcher | Version chains + corroboration records; four-validator deletion path |
| Colluding cells | Disputed absence remains flagged when quorum &lt; 4 attestations |
| Tampered storage | Snapshot store is content-addressed; batch Merkle + vault hash chain; rebuild fails closed on root mismatch |

## Demo and tests

- `npm run demo:civic-evidence` — offline walkthrough with as-of digests and rebuild check.
- `packages/civic-integrity/tests/wave4-evidence-*.test.ts` — determinism and full rebuild (I6).
- `cargo test -p sunrey_execution civic_evidence` — anchoring path.

## LICENSE_REQUIRED

Live institutional fetching, paid integrity API access, and testimony vault remain inactive capabilities in `packages/config/src/live-capabilities.ts`. Wave 4 does not set `SUNREY_LIVE_CAPABILITIES` or flip any `LIVE_*` flag.
## Independent observer cells (F4)

Source removals and edits are recorded only when independent observers sign
the same result. The implementation is in `src/evidence/observers.ts`, with
the fixture cells in `src/evidence/observer-fixtures.ts`.

- **Registry.** `ObserverCellRegistry` is append-only and hash-chained. Each
  cell has its own `sunrey-ed25519-v1` key (signing via `@solstice/security`),
  an operator id and a network-path label. Adding or removing a cell needs two
  distinct approvers.
- **Attestations.** Each cell fetches on its own and signs
  `{sourceId, kind, observedDigest, observedAt, cellId}`. The kind is
  `PRESENT`, `ABSENT`, `ALTERED` or `UNAVAILABLE`.
  - ABSENT means HTTP 404 or 410, or a redirect to an unrelated location.
  - UNAVAILABLE covers timeouts, 5xx, network errors and related redirects.
    It never counts.
- **Corroboration.** The default is `minCells = 2` with distinct operators,
  inside a 6-hour window.
  - Agreement records `cip.source.absence_attested.v1`.
  - Any disagreement records `cip.source.absence_disputed.v1` with every
    attestation.
  - Invalid signatures, unregistered cells and duplicate cells are rejected.
  - `ObserverContradictionTracker` flags cells that keep ending up in the
    minority of a dispute.
- **Anchoring.** Every attestation and corroboration result is sealed in the
  Evidence Vault and included as a leaf of the next evidence batch. The
  rebuild re-derives these leaves.
- **Fixture pipeline.**
  - The Borealis withdrawal is RECORDED: three cells see 410 and one times out.
  - The Alpina absence is DISPUTED: two cells see 404, one still sees the
    page, and one times out.
  - The old hard-coded `corroboratedDeletion` loop is gone.
