/**
 * Capsule-aware settlement recovery — preserves authorized terms when resuming workflows.
 * Uses ATLAS exception posture: query external state before further execution when uncertain.
 */

import { requiresProviderQueryBeforeMutation } from '../atlas/settlement-resilience/taxonomy.ts';
import type { SettlementException } from '../atlas/settlement-resilience/types.ts';

import { extractMaterialTerms } from './commitment.ts';
import { mayResumeAfterException } from './lifecycle.ts';
import type { EscLifecycleStatus } from './constants.ts';
import type { EconomicSettlementCapsule } from './types.ts';

export type EscRecoveryPlan = {
  readonly capsuleId: string;
  readonly preservedMaterialTermsCommitment: string;
  readonly mayResumeExecution: boolean;
  readonly requiresProviderStatusQuery: boolean;
  readonly targetStatus: EscLifecycleStatus;
  readonly reasons: readonly string[];
};

export function planCapsuleSettlementRecovery(input: {
  readonly capsule: EconomicSettlementCapsule;
  readonly exception: SettlementException | null;
  readonly externalStateUncertain: boolean;
  readonly statusQueryCompleted: boolean;
}): EscRecoveryPlan {
  const reasons: string[] = [];
  const material = extractMaterialTerms(input.capsule);
  const preservedMaterialTermsCommitment = input.capsule.materialTermsCommitment;
  if (materialTermsMatchCapsule(input.capsule, preservedMaterialTermsCommitment) === false) {
    reasons.push('TERMS_DRIFT_DETECTED');
  }
  const mayResume = mayResumeAfterException(input.capsule.lifecycleStatus) && reasons.length === 0;
  const failure = input.exception?.failureClassification ?? 'UNKNOWN_PROVIDER_RESULT';
  const requiresProviderStatusQuery =
    input.externalStateUncertain ||
    (input.exception !== null && requiresProviderQueryBeforeMutation(failure) && !input.statusQueryCompleted);

  let targetStatus: EscLifecycleStatus = input.capsule.lifecycleStatus;
  if (mayResume && !requiresProviderStatusQuery) {
    targetStatus = 'READY_FOR_EXECUTION';
  } else if (requiresProviderStatusQuery) {
    targetStatus = 'EXCEPTION';
    reasons.push('PROVIDER_STATUS_QUERY_REQUIRED');
  }

  return Object.freeze({
    capsuleId: input.capsule.capsuleId,
    preservedMaterialTermsCommitment,
    mayResumeExecution: mayResume && !requiresProviderStatusQuery,
    requiresProviderStatusQuery,
    targetStatus,
    reasons: Object.freeze(reasons),
  });
}

function materialTermsMatchCapsule(capsule: EconomicSettlementCapsule, expectedCommitment: string): boolean {
  return extractMaterialTerms(capsule).sourceAmountMinor === capsule.sourceAmountMinor && expectedCommitment === capsule.materialTermsCommitment;
}