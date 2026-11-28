import type { SettlementFailureClassification, SettlementRecoveryState } from './taxonomy.ts';

export const PREMATURE_RESERVATION_RELEASE_FORBIDDEN = true as const;

const SAFE_RELEASE_STATES: ReadonlySet<SettlementRecoveryState> = new Set([
  'RESOLVED',
  'EXTERNAL_RESULT_CONFIRMED',
]);

const BLOCKED_RELEASE_CLASSIFICATIONS: ReadonlySet<SettlementFailureClassification> = new Set([
  'UNKNOWN_PROVIDER_RESULT',
  'PROVIDER_TIMEOUT',
  'PARTIAL_SETTLEMENT',
  'CONFLICTING_SETTLEMENT_EVIDENCE',
  'NETWORK_PARTITION',
]);

export function mayReleaseReservation(input: {
  readonly recoveryState: SettlementRecoveryState;
  readonly failureClassification: SettlementFailureClassification;
  readonly uncertainExternal: boolean;
  readonly externalResultConfirmed: boolean;
}): { readonly allowed: boolean; readonly reason: string } {
  if (input.uncertainExternal && !input.externalResultConfirmed) {
    return Object.freeze({
      allowed: false,
      reason: 'funds committed to uncertain external transaction remain reserved',
    });
  }
  if (BLOCKED_RELEASE_CLASSIFICATIONS.has(input.failureClassification) && !SAFE_RELEASE_STATES.has(input.recoveryState)) {
    return Object.freeze({
      allowed: false,
      reason: `reservation protected for classification ${input.failureClassification}`,
    });
  }
  if (!SAFE_RELEASE_STATES.has(input.recoveryState)) {
    return Object.freeze({
      allowed: false,
      reason: `reservation release requires recovery state in ${[...SAFE_RELEASE_STATES].join(', ')}`,
    });
  }
  return Object.freeze({ allowed: true, reason: 'safe_resolution_confirmed' });
}