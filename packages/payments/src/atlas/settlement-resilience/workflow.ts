import {
  assertRecoveryTransition,
  defaultCompensationEligibility,
  defaultRetryEligibility,
  requiresProviderQueryBeforeMutation,
  type SettlementRecoveryState,
} from './taxonomy.ts';
import type {
  RecommendedRecoveryAction,
  RecoveryHistoryEntry,
  SettlementException,
  SettlementExceptionDraft,
} from './types.ts';
import { freezeSettlementException } from './types.ts';
import { recommendRecoveryForRail } from './rail-policies.ts';

function responsibleAuthorityFor(failure: SettlementException['failureClassification']) {
  if (failure === 'SECURITY_INCIDENT') {
    return 'SECURITY_INCIDENT_COMMANDER' as const;
  }
  if (failure === 'RECONCILIATION_MISMATCH' || failure === 'CONFLICTING_SETTLEMENT_EVIDENCE') {
    return 'SETTLEMENT_CONTROLLER' as const;
  }
  return 'OPERATIONS_ANALYST' as const;
}

function requiredApprovalsFor(failure: SettlementException['failureClassification']) {
  if (failure === 'SECURITY_INCIDENT') {
    return Object.freeze(['SECURITY_INCIDENT_COMMANDER', 'COMPLIANCE_OFFICER'] as const);
  }
  if (defaultCompensationEligibility(failure)) {
    return Object.freeze(['SETTLEMENT_CONTROLLER', 'TREASURY_OFFICER'] as const);
  }
  return Object.freeze(['OPERATIONS_ANALYST'] as const);
}

export function openSettlementException(draft: SettlementExceptionDraft): SettlementException {
  const retryEligible = defaultRetryEligibility(draft.failureClassification);
  const compensationEligible = defaultCompensationEligibility(draft.failureClassification);
  const uncertainExternal = draft.financialExposure.some((row) => row.uncertainExternal);
  const recommendation = recommendRecoveryForRail({
    rail: draft.settlementInstruction.settlementRail,
    failure: draft.failureClassification,
    queryCompleted: false,
    uncertainExternal,
    compensationEligible,
  });

  return freezeSettlementException({
    exceptionId: draft.exceptionId,
    settlementInstruction: Object.freeze({ ...draft.settlementInstruction }),
    affectedLegs: Object.freeze(draft.affectedLegs.map((leg) => Object.freeze({ ...leg }))),
    financialExposure: Object.freeze(draft.financialExposure.map((exp) => Object.freeze({ ...exp }))),
    lastConfirmedState: draft.lastConfirmedState,
    failureClassification: draft.failureClassification,
    evidenceReferences: Object.freeze([]),
    retryEligible,
    compensationEligible,
    responsibleAuthority: responsibleAuthorityFor(draft.failureClassification),
    requiredApprovals: requiredApprovalsFor(draft.failureClassification),
    resolutionDeadline: draft.resolutionDeadline ?? null,
    escalationStatus: 'NONE',
    recoveryState: 'EXCEPTION_DETECTED',
    reservationId: draft.reservationId ?? null,
    recommendedAction: recommendation.action,
    createdAt: draft.now,
    updatedAt: draft.now,
    recoveryHistory: Object.freeze([
      Object.freeze({
        at: draft.now,
        fromState: 'EXCEPTION_DETECTED',
        toState: 'EXCEPTION_DETECTED',
        actor: 'system',
        note: 'exception_detected',
        evidenceId: null,
      }),
    ]),
    settlementCertificateRef: null,
    revision: 0,
    leaseOwner: null,
    leaseUntil: null,
  });
}

export function beginInvestigation(exception: SettlementException, now: string): SettlementException {
  return transition(exception, 'INVESTIGATION_PENDING', now, 'system', 'investigation_started', null);
}

function transition(
  exception: SettlementException,
  to: SettlementRecoveryState,
  now: string,
  actor: string,
  note: string,
  evidenceId: string | null,
): SettlementException {
  assertRecoveryTransition(exception.recoveryState, to);
  const history: RecoveryHistoryEntry = Object.freeze({
    at: now,
    fromState: exception.recoveryState,
    toState: to,
    actor,
    note,
    evidenceId,
  });
  const uncertainExternal = exception.financialExposure.some((row) => row.uncertainExternal);
  const recommendation = recommendRecoveryForRail({
    rail: exception.settlementInstruction.settlementRail,
    failure: exception.failureClassification,
    queryCompleted: to === 'EXTERNAL_RESULT_CONFIRMED' || exception.recoveryState === 'EXTERNAL_RESULT_CONFIRMED',
    uncertainExternal: uncertainExternal && to !== 'RESOLVED',
    compensationEligible: exception.compensationEligible,
  });

  return freezeSettlementException({
    ...exception,
    recoveryState: to,
    updatedAt: now,
    recommendedAction: recommendation.action,
    recoveryHistory: Object.freeze([...exception.recoveryHistory, history]),
  });
}

export function requestStatusQuery(exception: SettlementException, now: string): SettlementException {
  if (!requiresProviderQueryBeforeMutation(exception.failureClassification) && !exception.financialExposure.some((e) => e.uncertainExternal)) {
    return transition(exception, 'SAFE_RETRY_ELIGIBLE', now, 'system', 'query_not_required', null);
  }
  return transition(exception, 'STATUS_QUERY_PENDING', now, 'system', 'provider_query_required', null);
}

export function markExternalResultConfirmed(
  exception: SettlementException,
  now: string,
  evidenceId: string,
): SettlementException {
  return transition(exception, 'EXTERNAL_RESULT_CONFIRMED', now, 'system', 'provider_result_confirmed', evidenceId);
}

export function markCompensationRequired(exception: SettlementException, now: string): SettlementException {
  return transition(exception, 'COMPENSATION_REQUIRED', now, 'system', 'compensation_required', null);
}

export function markApprovalPending(exception: SettlementException, now: string): SettlementException {
  return transition(exception, 'APPROVAL_PENDING', now, 'human', 'approvals_required', null);
}

export function beginRecoveryExecution(exception: SettlementException, now: string): SettlementException {
  if (exception.retryEligible === false && exception.compensationEligible === false) {
    throw new Error('recovery execution not permitted for this exception');
  }
  return transition(exception, 'RECOVERY_EXECUTING', now, 'system', 'recovery_executing', null);
}

export function resolveException(exception: SettlementException, now: string, evidenceId: string | null): SettlementException {
  return transition(exception, 'RESOLVED', now, 'human', 'resolved', evidenceId);
}

export function escalateException(exception: SettlementException, now: string): SettlementException {
  const next = transition(exception, 'ESCALATED', now, 'system', 'escalated', null);
  return freezeSettlementException({
    ...next,
    escalationStatus: 'CRITICAL',
  });
}

export function refreshRecommendation(exception: SettlementException): RecommendedRecoveryAction {
  const uncertainExternal = exception.financialExposure.some((row) => row.uncertainExternal);
  return recommendRecoveryForRail({
    rail: exception.settlementInstruction.settlementRail,
    failure: exception.failureClassification,
    queryCompleted:
      exception.recoveryState === 'EXTERNAL_RESULT_CONFIRMED' ||
      exception.recoveryState === 'RESOLVED' ||
      exception.recoveryState === 'SAFE_RETRY_ELIGIBLE',
    uncertainExternal,
    compensationEligible: exception.compensationEligible,
  });
}