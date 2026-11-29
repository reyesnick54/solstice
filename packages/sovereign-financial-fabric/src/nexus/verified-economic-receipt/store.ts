import type { VerReceiptHistoryEntry, VerifiedEconomicReceipt } from './types.ts';
import { appendVerReceiptHistory, getVerReceiptHistory } from './lifecycle.ts';

export type VerReceiptStore = {
  readonly put: (receipt: VerifiedEconomicReceipt) => void;
  readonly get: (receiptId: string) => VerifiedEconomicReceipt | undefined;
  readonly list: () => readonly VerifiedEconomicReceipt[];
  readonly historyFor: (correlationGraphCommitment: string) => readonly VerReceiptHistoryEntry[];
};

export function createVerReceiptStore(): VerReceiptStore {
  const byId = new Map<string, VerifiedEconomicReceipt>();
  const historyByCorrelation = new Map<string, readonly VerReceiptHistoryEntry[]>();

  return Object.freeze({
    put(receipt: VerifiedEconomicReceipt) {
      byId.set(receipt.receiptId, receipt);
      const prior = historyByCorrelation.get(receipt.correlationGraphCommitment) ?? [];
      historyByCorrelation.set(receipt.correlationGraphCommitment, appendVerReceiptHistory(prior, receipt));
    },
    get(receiptId: string) {
      return byId.get(receiptId);
    },
    list() {
      return Object.freeze([...byId.values()]);
    },
    historyFor(correlationGraphCommitment: string) {
      return Object.freeze(historyByCorrelation.get(correlationGraphCommitment) ?? []);
    },
  });
}

export function rehydrateVerHistoryFromStore(store: VerReceiptStore): readonly VerReceiptHistoryEntry[] {
  return getVerReceiptHistory(store.list());
}