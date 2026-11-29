/**
 * Secure transaction approval view — exact terms users must be able to review (SFF3-054 §14).
 */

import type { UserFacingFinancialStatus } from './financial-status.ts';

export type TransactionApprovalContractV1 = {
  readonly schema: 'sunrey.sff3.transaction-approval.v1';
  readonly approvalId: string;
  readonly status: UserFacingFinancialStatus;
  readonly recipient: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly nativeAssetQuantity: string | null;
  readonly feesMinor: string;
  readonly exchangeRate: string | null;
  readonly expectedProceedsMinor: string | null;
  readonly fundingSourceRef: string;
  readonly deliveryConditions: readonly string[];
  readonly quoteExpiresAt: string;
  readonly materialRisks: readonly string[];
  readonly simulationOnly: true;
  readonly independentlyVerifiable: true;
};

export function buildTransactionApprovalContract(input: {
  readonly approvalId: string;
  readonly status: UserFacingFinancialStatus;
  readonly recipient: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly nativeAssetQuantity?: string | null;
  readonly feesMinor: string;
  readonly exchangeRate?: string | null;
  readonly expectedProceedsMinor?: string | null;
  readonly fundingSourceRef: string;
  readonly deliveryConditions?: readonly string[];
  readonly quoteExpiresAt: string;
  readonly materialRisks?: readonly string[];
}): TransactionApprovalContractV1 {
  return Object.freeze({
    schema: 'sunrey.sff3.transaction-approval.v1',
    approvalId: input.approvalId,
    status: input.status,
    recipient: input.recipient,
    amountMinor: input.amountMinor,
    currency: input.currency,
    nativeAssetQuantity: input.nativeAssetQuantity ?? null,
    feesMinor: input.feesMinor,
    exchangeRate: input.exchangeRate ?? null,
    expectedProceedsMinor: input.expectedProceedsMinor ?? null,
    fundingSourceRef: input.fundingSourceRef,
    deliveryConditions: Object.freeze(input.deliveryConditions ?? []),
    quoteExpiresAt: input.quoteExpiresAt,
    materialRisks: Object.freeze(input.materialRisks ?? ['SIMULATION_ONLY']),
    simulationOnly: true,
    independentlyVerifiable: true,
  });
}