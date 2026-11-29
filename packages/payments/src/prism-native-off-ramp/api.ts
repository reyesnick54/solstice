/**
 * Institutional / product API contract surface for native asset off-ramp.
 * Orchestration only — no ledger authority.
 */

import type { NativeAssetOffRampRuntime } from './runtime.ts';

export function createNativeOffRampApi(runtime: NativeAssetOffRampRuntime) {
  return Object.freeze({
    saleQuote: (saleId: string) => runtime.quoteSale(saleId),
    authorizeSale: (saleId: string, evidence: string) => runtime.authorizeSale(saleId, evidence),
    submitSale: (saleId: string) => runtime.reserveAndSubmitSale(saleId),
    saleStatus: (saleId: string) => runtime.sales.get(saleId) ?? null,
    cancelSale: (saleId: string) => runtime.cancelSaleUnfilled(saleId),
    fiatProceeds: (accountRef: string) => runtime.availableFiatProceeds(accountRef),
    withdrawalQuote: (withdrawalId: string) => runtime.quoteWithdrawal(withdrawalId),
    authorizeWithdrawal: (
      withdrawalId: string,
      input: Parameters<NativeAssetOffRampRuntime['authorizeWithdrawal']>[1],
    ) => runtime.authorizeWithdrawal(withdrawalId, input),
    submitWithdrawal: (withdrawalId: string) => runtime.submitWithdrawal(withdrawalId),
    withdrawalStatus: (withdrawalId: string) => runtime.withdrawals.get(withdrawalId) ?? null,
  });
}