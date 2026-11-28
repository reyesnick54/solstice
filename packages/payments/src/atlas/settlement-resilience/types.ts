import type { ExecutionAuthority } from '../../../../permissions/src/execution-authority.ts';

import type {
  RecoveryApprovalRole,
  SettlementEscalationStatus,
  SettlementFailureClassification,
  SettlementRailId,
  SettlementRecoveryState,
} from './taxonomy.ts';

export type SettlementInstructionRef = {
  readonly instructionId: string;
  readonly operationId: string;
  readonly idempotencyKey: string;
  readonly institutionId: string;
  readonly providerId: string;
  readonly settlementRail: SettlementRailId;
  readonly currency: string;
  readonly amountMinor: string;
};

export type AffectedSettlementLeg = {
  readonly legIndex: number;
  readonly legId: string;
  readonly direction: 'DEBIT' | 'CREDIT';
  readonly amountMinor: string;
  readonly currency: string;
  readonly rail: SettlementRailId;
  readonly lastConfirmedState: string;
};

export type FinancialExposure = {
  readonly currency: string;
  readonly amountMinor: string;
  readonly reservationHeld: boolean;
  readonly uncertainExternal: boolean;
};

export type SettlementExceptionEvidenceRef = {
  readonly evidenceId: string;
  readonly kind: string;
  readonly sealedAt: string;
};

export type RecoveryHistoryEntry = {
  readonly at: string;
  readonly fromState: SettlementRecoveryState;
  readonly toState: SettlementRecoveryState;
  readonly actor: string;
  readonly note: string;
  readonly evidenceId: string | null;
};

export type SettlementException = {
  readonly exceptionId: string;
  readonly settlementInstruction: SettlementInstructionRef;
  readonly affectedLegs: readonly AffectedSettlementLeg[];
  readonly financialExposure: readonly FinancialExposure[];
  readonly lastConfirmedState: string;
  readonly failureClassification: SettlementFailureClassification;
  readonly evidenceReferences: readonly SettlementExceptionEvidenceRef[];
  readonly retryEligible: boolean;
  readonly compensationEligible: boolean;
  readonly responsibleAuthority: RecoveryApprovalRole;
  readonly requiredApprovals: readonly RecoveryApprovalRole[];
  readonly resolutionDeadline: string | null;
  readonly escalationStatus: SettlementEscalationStatus;
  readonly recoveryState: SettlementRecoveryState;
  readonly reservationId: string | null;
  readonly recommendedAction: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly recoveryHistory: readonly RecoveryHistoryEntry[];
  readonly settlementCertificateRef: string | null;
  readonly revision: number;
  readonly leaseOwner: string | null;
  readonly leaseUntil: string | null;
};

export type RecommendedRecoveryAction = {
  readonly action:
    | 'QUERY_PROVIDER'
    | 'SAFE_RETRY'
    | 'COMPENSATE'
    | 'ESCALATE'
    | 'AWAIT_APPROVAL'
    | 'RELEASE_RESERVATION'
    | 'NO_OP';
  readonly rationale: string;
  readonly requiresAuthority: boolean;
};

export type SettlementExceptionDraft = {
  readonly exceptionId: string;
  readonly settlementInstruction: SettlementInstructionRef;
  readonly affectedLegs: readonly AffectedSettlementLeg[];
  readonly financialExposure: readonly FinancialExposure[];
  readonly lastConfirmedState: string;
  readonly failureClassification: SettlementFailureClassification;
  readonly reservationId?: string | null;
  readonly resolutionDeadline?: string | null;
  readonly now: string;
};

export type CompensationExecutionIntent = {
  readonly exceptionId: string;
  readonly originalJournalId: string;
  readonly reason: string;
  readonly authority: ExecutionAuthority;
};

export type EmergencyPauseScope =
  | { readonly kind: 'INSTITUTION'; readonly institutionId: string }
  | { readonly kind: 'CURRENCY'; readonly currency: string }
  | { readonly kind: 'ACCOUNT_GROUP'; readonly accountGroupId: string }
  | { readonly kind: 'PROVIDER'; readonly providerId: string }
  | { readonly kind: 'SETTLEMENT_ROUTE'; readonly routeId: string }
  | { readonly kind: 'FINANCIAL_CAPABILITY'; readonly capabilityId: string }
  | { readonly kind: 'NATIVE_EXCHANGE_MARKET'; readonly marketId: string };

export type EmergencyPauseRecord = {
  readonly pauseId: string;
  readonly scope: EmergencyPauseScope;
  readonly reason: string;
  readonly createdAt: string;
  readonly createdBy: string;
  readonly active: boolean;
  readonly obligationsPreserved: true;
  readonly evidenceDestroyed: false;
};

export type OpsConsoleSnapshot = {
  readonly generatedAt: string;
  readonly unresolvedCount: number;
  readonly exposureByCurrency: Readonly<Record<string, string>>;
  readonly oldestUnresolvedAgeSeconds: number;
  readonly affectedProviders: readonly string[];
  readonly exceptions: readonly SettlementException[];
  readonly recommendedActions: Readonly<Record<string, RecommendedRecoveryAction>>;
  readonly approvalRequirements: Readonly<Record<string, readonly RecoveryApprovalRole[]>>;
  readonly activePauses: readonly EmergencyPauseRecord[];
};

export function freezeSettlementException(row: SettlementException): SettlementException {
  return Object.freeze({
    ...row,
    affectedLegs: Object.freeze(row.affectedLegs.map((leg) => Object.freeze({ ...leg }))),
    financialExposure: Object.freeze(row.financialExposure.map((exp) => Object.freeze({ ...exp }))),
    evidenceReferences: Object.freeze(row.evidenceReferences.map((ref) => Object.freeze({ ...ref }))),
    requiredApprovals: Object.freeze([...row.requiredApprovals]),
    recoveryHistory: Object.freeze(row.recoveryHistory.map((entry) => Object.freeze({ ...entry }))),
  });
}