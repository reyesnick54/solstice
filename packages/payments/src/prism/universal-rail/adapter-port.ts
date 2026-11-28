import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { Money } from '../../../../money/src/money.ts';
import type {
  FinancialRailInstruction,
  FinancialRailQuote,
  FinancialRailRecord,
  FinancialRailResponseClassification,
  OperationResult,
} from './types.ts';

export type FinancialRailCapabilities = {
  readonly rail: FinancialRailRecord;
  readonly liquidityReservationSupported: boolean;
  readonly cancellationSupported: boolean;
  readonly refundSupported: boolean;
};

export type FundingInstructionValidation = {
  readonly valid: boolean;
  readonly reasons: readonly string[];
};

export type PayoutDestinationValidation = FundingInstructionValidation;

export type QuotationRequest = {
  readonly railId: string;
  readonly sourceAmount: Money;
  readonly destinationCurrency: string;
  readonly indicativeOnly: boolean;
};

export type LiquidityReservation = {
  readonly reservationId: string;
  readonly expiresAt: UtcInstant;
  readonly reservedAmountMinor: bigint;
};

export type TransactionStatus = {
  readonly transactionId: string;
  readonly classification: FinancialRailResponseClassification;
  readonly providerReference: string;
  readonly updatedAt: UtcInstant;
};

export type FinalityEvidence = {
  readonly transactionId: string;
  readonly classification: FinancialRailResponseClassification;
  readonly evidenceRef: string;
  readonly observedAt: UtcInstant;
  readonly ledgerAuthority: false;
};

export type ReconciliationRecord = {
  readonly recordId: string;
  readonly transactionId: string;
  readonly amountMinor: bigint;
  readonly currency: string;
  readonly providerReference: string;
};

export type ProviderHealth = {
  readonly providerId: string;
  readonly available: boolean;
  readonly degraded: boolean;
  readonly checkedAt: UtcInstant;
};

/**
 * Canonical PRISM financial rail adapter port.
 * Provider-specific DTOs remain inside adapter implementations.
 */
export type FinancialRailAdapter = {
  readonly railId: string;
  getCapabilities(): FinancialRailCapabilities;
  getOperationalStatus(): OperationResult<{ readonly status: 'OPERATIONAL' | 'DEGRADED' | 'OUTAGE' }>;
  validateFundingInstructions(input: {
    readonly accountRef: string;
    readonly method: string;
    readonly amount: Money;
  }): FundingInstructionValidation;
  validatePayoutDestination(input: {
    readonly destinationRef: string;
    readonly method: string;
    readonly amount: Money;
  }): PayoutDestinationValidation;
  requestQuotation(request: QuotationRequest): Promise<OperationResult<FinancialRailQuote>>;
  requestLiquidityReservation(
    quoteId: string,
    amount: Money,
  ): Promise<OperationResult<LiquidityReservation>>;
  initiateAuthorizedFunding(instruction: FinancialRailInstruction): Promise<OperationResult<TransactionStatus>>;
  initiateAuthorizedPayout(instruction: FinancialRailInstruction): Promise<OperationResult<TransactionStatus>>;
  retrieveTransactionStatus(transactionId: string): Promise<OperationResult<TransactionStatus>>;
  retrieveFinalityEvidence(transactionId: string): Promise<OperationResult<FinalityEvidence>>;
  requestCancellation(transactionId: string): Promise<OperationResult<TransactionStatus>>;
  requestRefundOrReturn(transactionId: string): Promise<OperationResult<TransactionStatus>>;
  retrieveReconciliationRecords(transactionId: string): Promise<OperationResult<readonly ReconciliationRecord[]>>;
  retrieveProviderHealth(): OperationResult<ProviderHealth>;
};

export function unsupported<T>(operation: string): OperationResult<T> {
  return Object.freeze({ ok: false, code: 'UNSUPPORTED_OPERATION', operation });
}