import type { Sff3InventoryRow } from './types.ts';

export function buildFormalAssuranceInventory(): readonly Sff3InventoryRow[] {
  return Object.freeze([
    {
      category: 'Monetary conservation',
      artifact: 'packages/sunrey-chain/src/economics/supply.ts',
      owner: 'packages/sunrey-chain',
      reusableForSff3: true,
      notes: 'Native supply reconciliation; extend via conformance not reimplementation',
    },
    {
      category: 'Blockchain formal models',
      artifact: 'packages/sunrey-chain/formal/tla',
      owner: 'packages/sunrey-chain',
      reusableForSff3: true,
      notes: 'Chunk 61 TLA+ specs; SFF3 references not duplicates',
    },
    {
      category: 'Ledger balance invariants',
      artifact: 'packages/ledger/src/invariants.ts',
      owner: 'packages/ledger',
      reusableForSff3: true,
      notes: 'assertBalanced, idempotency, no float',
    },
    {
      category: 'Custody reconciliation',
      artifact: 'packages/custody/src',
      owner: 'packages/custody',
      reusableForSff3: true,
      notes: 'Simulation custody; shortfall exception paths',
    },
    {
      category: 'Property-based / fuzz assurance',
      artifact: 'packages/sunrey-chain/src/assurance',
      owner: 'packages/sunrey-chain',
      reusableForSff3: true,
      notes: 'Chunk 56 deterministic property campaigns',
    },
    {
      category: 'Model-checking infrastructure',
      artifact: 'packages/sunrey-chain/src/formal/explore.ts',
      owner: 'packages/sunrey-chain',
      reusableForSff3: true,
      notes: 'Executable TLC twin pattern replicated in SFF3 formal-assurance',
    },
    {
      category: 'Institutional deposit conservation',
      artifact: 'packages/sunrey-chain/src/atlas/programmable-deposits/conservation.ts',
      owner: 'packages/sunrey-chain',
      reusableForSff3: true,
      notes: 'Liability conservation registry',
    },
    {
      category: 'Settlement resilience',
      artifact: 'tests/sff3-014-atlas-settlement-exception.test.ts',
      owner: 'packages/sovereign-financial-fabric',
      reusableForSff3: true,
      notes: 'Settlement exception handling acceptance',
    },
    {
      category: 'Agent authorization firewall',
      artifact: 'tests/sff3-015-atlas-agent-financial-firewall.test.ts',
      owner: 'packages/sovereign-financial-fabric',
      reusableForSff3: true,
      notes: 'Agent cannot bypass Kernel path',
    },
    {
      category: 'Economic claim deduplication',
      artifact: 'tests/sff3-045-nexus-machine-economic-communications.test.ts',
      owner: 'packages/sovereign-financial-fabric',
      reusableForSff3: true,
      notes: 'Machine economic message dedup vectors',
    },
    {
      category: 'SFF3 invariant registry',
      artifact: 'packages/sovereign-financial-fabric/formal/registry/sff3-invariant-registry.json',
      owner: 'packages/sovereign-financial-fabric/src/formal-assurance',
      reusableForSff3: true,
      notes: 'Canonical SFF3-055 registry introduced in this chunk',
    },
  ]);
}