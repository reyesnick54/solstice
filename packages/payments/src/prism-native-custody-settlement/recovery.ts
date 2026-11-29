import { randomUUID } from 'node:crypto';

import type { NativeSettlementRecoveryCase } from './types.ts';

export type RecoveryClassification = NativeSettlementRecoveryCase['classification'];

export function classifySettlementRecovery(input: {
  readonly settlementId: string;
  readonly fiatLegComplete: boolean;
  readonly nativeDelivered: boolean;
  readonly nativeReservationOk: boolean;
  readonly chainSubmissionTimedOut: boolean;
  readonly txResultUnknown: boolean;
  readonly workerCrashed: boolean;
  readonly reconciliationMismatch: boolean;
  readonly duplicateFill: boolean;
  readonly chainUnavailable: boolean;
}): NativeSettlementRecoveryCase | null {
  let classification: RecoveryClassification | null = null;
  if (input.duplicateFill) {
    classification = 'DUPLICATE_FILL';
  } else if (input.reconciliationMismatch) {
    classification = 'RECONCILIATION_MISMATCH';
  } else if (input.workerCrashed) {
    classification = 'WORKER_CRASH';
  } else if (input.chainUnavailable) {
    classification = 'CHAIN_UNAVAILABLE';
  } else if (input.chainSubmissionTimedOut) {
    classification = 'CHAIN_SUBMISSION_TIMEOUT';
  } else if (input.txResultUnknown) {
    classification = 'UNKNOWN_TX_RESULT';
  } else if (!input.nativeReservationOk) {
    classification = 'NATIVE_RESERVATION_FAILURE';
  } else if (input.fiatLegComplete && !input.nativeDelivered) {
    classification = 'FIAT_COMPLETE_NATIVE_PENDING';
  }
  if (!classification) {
    return null;
  }
  return Object.freeze({
    recoveryId: `pnrec_${randomUUID().replace(/-/g, '')}`,
    settlementId: input.settlementId,
    classification,
    resumable:
      classification !== 'DUPLICATE_FILL' &&
      classification !== 'RECONCILIATION_MISMATCH',
    evidenceRefs: Object.freeze([]),
  });
}

export function resumeInterruptedSettlement(
  existing: PerFillSnapshot,
  recovery: NativeSettlementRecoveryCase,
): PerFillSnapshot {
  if (!recovery.resumable) {
    return Object.freeze({ ...existing, settlementStatus: 'FAILED' });
  }
  return Object.freeze({
    ...existing,
    settlementStatus: existing.settlementStatus === 'FAILED' ? 'REQUIRES_RECOVERY' : existing.settlementStatus,
  });
}

export type PerFillSnapshot = {
  readonly settlementStatus:
    | 'PENDING'
    | 'RESERVED'
    | 'SETTLING'
    | 'DELIVERED'
    | 'COMPLETED'
    | 'FAILED'
    | 'REQUIRES_RECOVERY'
    | 'RECONCILIATION_MISMATCH';
};