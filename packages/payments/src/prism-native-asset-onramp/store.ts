import type { NativeAssetPurchaseIntent, FundingInstruction } from './types.ts';

export type OnRampPersistenceSnapshot = {
  readonly fundings: readonly FundingInstruction[];
  readonly purchases: readonly NativeAssetPurchaseIntent[];
  readonly processedFundingKeys: readonly string[];
  readonly processedPurchaseKeys: readonly string[];
};

export class OnRampMemoryStore {
  readonly fundings = new Map<string, FundingInstruction>();
  readonly purchases = new Map<string, NativeAssetPurchaseIntent>();
  readonly processedFundingKeys = new Set<string>();
  readonly processedPurchaseKeys = new Set<string>();

  snapshot(): OnRampPersistenceSnapshot {
    return Object.freeze({
      fundings: Object.freeze([...this.fundings.values()]),
      purchases: Object.freeze([...this.purchases.values()]),
      processedFundingKeys: Object.freeze([...this.processedFundingKeys]),
      processedPurchaseKeys: Object.freeze([...this.processedPurchaseKeys]),
    });
  }

  restore(snapshot: OnRampPersistenceSnapshot): void {
    this.fundings.clear();
    this.purchases.clear();
    this.processedFundingKeys.clear();
    this.processedPurchaseKeys.clear();
    for (const row of snapshot.fundings) this.fundings.set(row.fundingId, row);
    for (const row of snapshot.purchases) this.purchases.set(row.purchaseId, row);
    for (const key of snapshot.processedFundingKeys) this.processedFundingKeys.add(key);
    for (const key of snapshot.processedPurchaseKeys) this.processedPurchaseKeys.add(key);
  }
}