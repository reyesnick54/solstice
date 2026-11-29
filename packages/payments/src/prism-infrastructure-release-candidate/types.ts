import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { RefundReasonKind, WithdrawalChannelKind, ProviderIncidentKind, OperationalRestrictionScope, RecoveryActionState } from './taxonomy.ts';

export type FinancialPartyRef = {
  readonly partyId: string;
  readonly role: 'CUSTOMER' | 'MERCHANT' | 'PROVIDER' | 'TREASURY' | 'INSTITUTION';
};

export type RefundAndReturnInstruction = {
  readonly schemaVersion: 'sunrey.refund-and-return-instruction.v1';
  readonly instructionId: string;
  readonly originalTransactionRef: string;
  readonly refundOrReturnId: string;
  readonly affectedParties: readonly FinancialPartyRef[];
  readonly originalFundingSource: {
    readonly sourceClass: 'FIAT_ACCOUNT' | 'EXTERNAL_STABLECOIN' | 'NATIVE_SALE_PROCEEDS' | 'MERCHANT_ACQUIRING';
    readonly sourceRef: string;
    readonly nativeAssetInvolved: boolean;
  };
  readonly eligibleRefundAmountMinor: bigint;
  readonly currency: CurrencyCode;
  readonly refundReason: RefundReasonKind;
  readonly requiredApprovals: readonly string[];
  readonly settlementDependencies: readonly string[];
  readonly applicableFeesMinor: bigint;
  readonly evidenceReferences: readonly string[];
  readonly idempotencyKey: string;
  readonly createdAt: UtcInstant;
};

export type WithdrawalOrchestrationRequest = {
  readonly withdrawalId: string;
  readonly channel: WithdrawalChannelKind;
  readonly accountRef: string;
  readonly amountMinor: bigint;
  readonly currency: CurrencyCode;
  readonly destinationRef: string;
  readonly reservationId: string | null;
  readonly idempotencyKey: string;
};

export type RecoveryActionRecord = {
  readonly actionId: string;
  readonly originalTransactionRef: string;
  readonly lastVerifiedState: string;
  readonly policyRef: string;
  readonly requiredApprovals: readonly string[];
  readonly approvalSatisfied: boolean;
  readonly state: RecoveryActionState;
  readonly incidentKind: ProviderIncidentKind | null;
  readonly evidenceReferences: readonly string[];
  readonly createdAt: UtcInstant;
  readonly updatedAt: UtcInstant;
};

export type OperationalRestrictionRecord = {
  readonly restrictionId: string;
  readonly scope: OperationalRestrictionScope;
  readonly targetRef: string;
  readonly lawfulBasisRef: string;
  readonly proportionalityNote: string;
  readonly authorizationRef: string;
  readonly activeFrom: UtcInstant;
  readonly activeUntil: UtcInstant | null;
  readonly documentationRef: string;
};

export type CustomerWithdrawalTransparencyView = {
  readonly accountRef: string;
  readonly currency: CurrencyCode;
  readonly availableFiatBalanceMinor: bigint;
  readonly restrictedFundsMinor: bigint;
  readonly pendingSaleProceedsMinor: bigint;
  readonly pendingWithdrawalsMinor: bigint;
  readonly verificationRequired: readonly string[];
  readonly expectedSettlementTiming: string;
  readonly applicableFeesMinor: bigint;
  readonly withdrawalExceptionStatus: string | null;
  readonly generatedAt: UtcInstant;
};

export type OperationalRecoveryDashboard = {
  readonly unresolvedTransactionCount: number;
  readonly customersAffectedCount: number;
  readonly exposureByCurrency: Readonly<Record<string, string>>;
  readonly providerHealthSummary: Readonly<Record<string, 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE'>>;
  readonly pendingRefundsCount: number;
  readonly settlementDiscrepancyCount: number;
  readonly recoveryActions: readonly RecoveryActionRecord[];
  readonly approvalsRequiredCount: number;
  readonly generatedAt: UtcInstant;
};

export function freezeRefundAndReturnInstruction(
  input: RefundAndReturnInstruction,
): RefundAndReturnInstruction {
  return Object.freeze({
    ...input,
    affectedParties: Object.freeze(input.affectedParties.map((p) => Object.freeze({ ...p }))),
    originalFundingSource: Object.freeze({ ...input.originalFundingSource }),
    requiredApprovals: Object.freeze([...input.requiredApprovals]),
    settlementDependencies: Object.freeze([...input.settlementDependencies]),
    evidenceReferences: Object.freeze([...input.evidenceReferences]),
  });
}