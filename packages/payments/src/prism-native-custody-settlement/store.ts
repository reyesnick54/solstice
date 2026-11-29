import type { NativeAssetSettlementInstruction, PerFillFinancialSettlement } from './types.ts';
import type { NativeSettlementRecoveryCase } from './types.ts';

export type PrismNativeSettlementStore = {
  readonly instructions: Map<string, NativeAssetSettlementInstruction>;
  readonly fills: Map<string, PerFillFinancialSettlement>;
  readonly fillRefsSeen: Set<string>;
  readonly recoveryCases: Map<string, NativeSettlementRecoveryCase>;
  readonly seenChainTxIds: Set<string>;
  readonly atlasCapsuleRefs: Map<string, string>;
};

export function createPrismNativeSettlementStore(): PrismNativeSettlementStore {
  return {
    instructions: new Map(),
    fills: new Map(),
    fillRefsSeen: new Set(),
    recoveryCases: new Map(),
    seenChainTxIds: new Set(),
    atlasCapsuleRefs: new Map(),
  };
}

export function rehydratePrismNativeSettlementStore(snapshot: {
  readonly instructions: readonly NativeAssetSettlementInstruction[];
  readonly fills: readonly PerFillFinancialSettlement[];
  readonly recoveryCases: readonly NativeSettlementRecoveryCase[];
  readonly seenChainTxIds: readonly string[];
}): PrismNativeSettlementStore {
  const store = createPrismNativeSettlementStore();
  for (const row of snapshot.instructions) {
    store.instructions.set(row.settlementId, row);
  }
  for (const row of snapshot.fills) {
    store.fills.set(row.fillRef, row);
    if (row.duplicateFillBlocked) {
      store.fillRefsSeen.add(row.fillRef);
    } else if (row.settlementStatus === 'COMPLETED') {
      store.fillRefsSeen.add(row.fillRef);
    }
  }
  for (const row of snapshot.recoveryCases) {
    store.recoveryCases.set(row.recoveryId, row);
  }
  for (const tx of snapshot.seenChainTxIds) {
    store.seenChainTxIds.add(tx);
  }
  return store;
}

export function exportPrismNativeSettlementStore(store: PrismNativeSettlementStore): {
  readonly instructions: readonly NativeAssetSettlementInstruction[];
  readonly fills: readonly PerFillFinancialSettlement[];
  readonly recoveryCases: readonly NativeSettlementRecoveryCase[];
  readonly seenChainTxIds: readonly string[];
} {
  return Object.freeze({
    instructions: Object.freeze([...store.instructions.values()]),
    fills: Object.freeze([...store.fills.values()]),
    recoveryCases: Object.freeze([...store.recoveryCases.values()]),
    seenChainTxIds: Object.freeze([...store.seenChainTxIds]),
  });
}