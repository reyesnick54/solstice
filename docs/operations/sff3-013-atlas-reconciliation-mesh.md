# SFF3-013 — ATLAS Continuous Institutional Reconciliation Mesh

Canonical owner: `packages/sunrey-chain/src/atlas/reconciliation-mesh` (extends SFF3-005 ATLAS).

## Scope

- Institution-specific reconciliation profiles
- Multi-source hierarchical matching (ledger, bank, provider, custody, chain, FX, settlement certificates)
- Incremental and full reconciliation with restart-safe checkpoints
- Institutional financial discrepancy registry
- Material discrepancy targeted suspension (simulation risk port)
- Helios read-only reconciliation analysis (no correction authority)
- Compensating corrections only through authorized Universal Ledger port
- ATLAS Settlement Certificate binding for reconciliation evidence
- Machine-readable operational metrics (`sunrey.atlas.reconciliation-metrics.v1`)

## Non-goals

- No silent balance mutation or historical posting edits
- No LIVE connectivity or Execution Authority issuance from the mesh
- No second ledger or parallel reconciliation authority

## Harness

```bash
node --experimental-strip-types --disable-warning=ExperimentalWarning \
  --test packages/sunrey-chain/src/atlas/reconciliation-mesh/reconciliation-mesh.test.ts
```

Simulation scenarios are exposed via `runAtlasReconciliationMeshSimulations`.