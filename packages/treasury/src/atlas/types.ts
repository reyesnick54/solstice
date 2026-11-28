import type { Jurisdiction } from '../../../domain/src/jurisdiction.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';

export type { Jurisdiction, UtcInstant };
import type { SpendabilityDecisionId, SpendabilityRequestId, SpendabilityReservationId } from './ids.ts';
import type { SpendabilityReason, SpendabilityReasonCode } from './reason-codes.ts';

export const SPENDABILITY_DECISION_STATUSES = [
  'APPROVED',
  'PARTIALLY_APPROVED',
  'REJECTED',
  'DEFERRED',
] as const;

export type SpendabilityDecisionStatus = (typeof SPENDABILITY_DECISION_STATUSES)[number];

export const ECONOMIC_ACTION_TYPES = [
  'INSTITUTIONAL_PAYMENT',
  'INSTITUTIONAL_TRANSFER',
  'AGENT_INITIATED_PAYMENT',
  'TREASURY_SETTLEMENT',
  'FX_CONVERSION',
] as const;

export type EconomicActionType = (typeof ECONOMIC_ACTION_TYPES)[number];

export type SpendabilityRequest = {
  readonly requestId: SpendabilityRequestId;
  readonly institutionId: string;
  readonly accountRef: string;
  readonly currency: string;
  readonly requestedAmountMinor: bigint;
  readonly economicActionType: EconomicActionType;
  readonly authorizedPrincipalId: string;
  readonly agentId: string | null;
  readonly mandateRef: string | null;
  readonly counterpartyRef: string;
  readonly jurisdiction: Jurisdiction;
  readonly policyRef: string;
  readonly requestExpiresAt: UtcInstant;
};

export type AppliedRestriction = {
  readonly kind: string;
  readonly limitMinor: bigint | null;
  readonly sourceRef: string;
};

export type SpendabilityDecision = {
  readonly decisionId: SpendabilityDecisionId;
  readonly requestId: SpendabilityRequestId;
  readonly institutionId: string;
  readonly accountRef: string;
  readonly currency: string;
  readonly requestedAmountMinor: bigint;
  readonly verifiedEligibleAmountMinor: bigint;
  readonly status: SpendabilityDecisionStatus;
  readonly evidenceRefs: readonly string[];
  readonly appliedRestrictions: readonly AppliedRestriction[];
  readonly policyVersion: string;
  readonly riskDecisionRef: string | null;
  readonly reservationRequirements: {
    readonly required: boolean;
    readonly reservationId: SpendabilityReservationId | null;
    readonly holdAmountMinor: bigint | null;
  };
  readonly decisionExpiresAt: UtcInstant;
  readonly reasonCodes: readonly SpendabilityReasonCode[];
  readonly reasons: readonly SpendabilityReason[];
  readonly decisionHash: string;
  readonly decidedAt: UtcInstant;
};

export type AgentSpendLimits = {
  readonly transactionLimitMinor: bigint;
  readonly dailyRemainingMinor: bigint;
  readonly mandateRevoked: boolean;
  readonly policyRef: string;
};

export type InstitutionalAccountFinancialView = {
  readonly institutionId: string;
  readonly accountRef: string;
  readonly currency: string;
  readonly ledgerBalanceMinor: bigint;
  readonly verifiedAvailableMinor: bigint;
  readonly restrictedMinor: bigint;
  /** When true, verifiedAvailableMinor already nets provider holds — do not subtract holds again. */
  readonly availableAlreadyIncludesHolds: boolean;
  readonly unsettledInboundMinor: bigint;
  readonly allowUnsettledAsAvailable: boolean;
  readonly accountStatus: 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
  readonly ownershipPrincipalId: string;
  readonly reconciliationStatus: 'MATCHED' | 'BREAK' | 'UNKNOWN';
  readonly evidenceObservedAt: UtcInstant;
  readonly evidenceRef: string;
  readonly sourceSequenceHash: string;
  readonly institutionAvailable: boolean;
};