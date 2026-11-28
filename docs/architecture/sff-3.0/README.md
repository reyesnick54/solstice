# SFF 3.0 — repository engineering baseline (SFF3-001)

Sovereign Financial Fabric **3.0** modernization begins from an evidence-backed audit of `main`. This directory holds the **SFF3-001** deliverables only. No application behavior, monetary supply, genesis allocations, or `LIVE_*` flags are changed by these documents.

**Audited commit:** `576dccd88b0a50dba39a226237e5262527b9f5f8` (recorded in each machine artifact).

**Posture:** `ENVIRONMENT=simulation`. All regulated external connectivity remains fixture/sandbox.

## Technology families

| Family | Focus | Canonical spine to extend |
| --- | --- | --- |
| **ATLAS** | Adaptive Trusted Ledger & Atomic Settlement | `packages/ledger`, `services/accounts`, Evidence Vault, chain finality |
| **PRISM** | Programmable Rail Integration & Settlement Mechanism | `packages/payments`, provider runtime, Kernel corridor policy |
| **NEXUS** | Network for Economic Exchange & Unified Signaling | `packages/events`, `services/api`, exchange/HIN/EAF read paths |

## Deliverables index

| # | Deliverable | Artifact |
| --- | --- | --- |
| 1 | Repository capability inventory | [`sff-3.0-capability-inventory.json`](./sff-3.0-capability-inventory.json) |
| 2 | ATLAS gap matrix | [`atlas-gap-matrix.json`](./atlas-gap-matrix.json) |
| 3 | PRISM gap matrix | [`prism-gap-matrix.json`](./prism-gap-matrix.json) |
| 4 | NEXUS gap matrix | [`nexus-gap-matrix.json`](./nexus-gap-matrix.json) |
| 5 | Authority & ownership map | [`authority-ownership-map.json`](./authority-ownership-map.json) |
| 6 | Dependency graph | [`dependency-graph.json`](./dependency-graph.json) |
| 7 | Security & regulatory register | [`security-regulatory-register.json`](./security-regulatory-register.json) |
| 8 | Work-package recommendations (60 WP) | [`work-package-recommendations.json`](./work-package-recommendations.json) |
| 9 | Baseline CI / test results | [`baseline-ci-results.json`](./baseline-ci-results.json) |
| 10 | Executive summary | [`EXECUTIVE_ENGINEERING_SUMMARY.md`](./EXECUTIVE_ENGINEERING_SUMMARY.md) |

Human-readable gap analysis: [`SFF_3_0_ARCHITECTURE_GAP_ANALYSIS.md`](./SFF_3_0_ARCHITECTURE_GAP_ANALYSIS.md).

Family summaries: [ATLAS](./ATLAS_GAP_ANALYSIS.md) · [PRISM](./PRISM_GAP_ANALYSIS.md) · [NEXUS](./NEXUS_GAP_ANALYSIS.md).

## Regeneration

Machine artifacts are generated from manifest and repository evidence:

```bash
node scripts/generate-sff30-audit-artifacts.mjs
```

The generator does not enable production or mutate financial state.

## Related canonical documents

- [Architecture constitution](../constitution.md)
- [Manifest](../manifest.json)
- [Chunk dependencies](../chunk-dependencies.md)
- [Canonical implementation inventory (Phase A)](../../productization/SUNREY_CANONICAL_IMPLEMENTATION_INVENTORY.md)
- [Authority map (productization freeze)](../../productization/sunrey-authority-map.json)

## Chunk declaration

[`../chunks/sff3-001-baseline-audit.json`](../chunks/sff3-001-baseline-audit.json) records this audit chunk. It requires no new protected capabilities.