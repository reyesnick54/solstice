import type { UtcInstant } from '../../../domain/src/time.ts';
import { SUPPORTED_INSTITUTIONAL_CURRENCIES } from './taxonomy.ts';
import type {
  AccountSequenceCursor,
  InstitutionalFinancialObservation,
  SequenceAnomaly,
} from './clt-types.ts';
import type { SequenceAnomalyKind, SequenceAssuranceLevel } from './taxonomy.ts';

export type SequenceAnalysis = {
  readonly accepted: boolean;
  readonly anomalies: readonly SequenceAnomaly[];
  readonly nextCursor: AccountSequenceCursor;
};

function accountKey(obs: Pick<InstitutionalFinancialObservation, 'institutionId' | 'tenantId' | 'pseudonymousAccountRef'>): string {
  return `${obs.institutionId}|${obs.tenantId}|${obs.pseudonymousAccountRef}`;
}

export function analyzeSequence(
  observation: InstitutionalFinancialObservation,
  cursor: AccountSequenceCursor | undefined,
  priorObservations: readonly InstitutionalFinancialObservation[],
  now: UtcInstant,
): SequenceAnalysis {
  const anomalies: SequenceAnomaly[] = [];
  const baseCursor: AccountSequenceCursor = cursor ?? {
    institutionId: observation.institutionId,
    tenantId: observation.tenantId,
    pseudonymousAccountRef: observation.pseudonymousAccountRef,
    lastAcceptedSequence: null,
    sequenceAssurance: observation.sequenceAssurance,
    lastObservationId: null,
  };

  if (!SUPPORTED_INSTITUTIONAL_CURRENCIES.includes(observation.currency as (typeof SUPPORTED_INSTITUTIONAL_CURRENCIES)[number])) {
    anomalies.push({
      kind: 'UNSUPPORTED_CURRENCY',
      observationId: observation.observationId,
      details: `currency ${observation.currency} is not in supported institutional set`,
      detectedAt: now,
    });
  }

  const duplicate = priorObservations.find(
    (row) =>
      row.idempotencyKey === observation.idempotencyKey ||
      (observation.sourceEventSequence !== null &&
        row.sourceEventSequence === observation.sourceEventSequence &&
        row.pseudonymousAccountRef === observation.pseudonymousAccountRef),
  );
  if (duplicate) {
    anomalies.push({
      kind: 'DUPLICATE',
      observationId: observation.observationId,
      details: `duplicate of observation ${duplicate.observationId}`,
      detectedAt: now,
    });
    return {
      accepted: false,
      anomalies: Object.freeze(anomalies),
      nextCursor: baseCursor,
    };
  }

  if (observation.sequenceAssurance === 'SNAPSHOT_ONLY' || observation.sequenceAssurance === 'WEAK_SEQUENCE') {
    return {
      accepted: true,
      anomalies: Object.freeze([
        ...anomalies,
        {
          kind: 'STALE_ACCOUNT',
          observationId: observation.observationId,
          details: `${observation.sequenceAssurance} requires snapshot reconciliation`,
          detectedAt: now,
        },
      ]),
      nextCursor: {
        ...baseCursor,
        sequenceAssurance: observation.sequenceAssurance,
        lastObservationId: observation.observationId,
      },
    };
  }

  const seq = observation.sourceEventSequence;
  if (seq === null) {
    anomalies.push({
      kind: 'MISSING_EVENT',
      observationId: observation.observationId,
      details: 'reliable-sequence institution omitted sourceEventSequence',
      detectedAt: now,
    });
    return { accepted: false, anomalies: Object.freeze(anomalies), nextCursor: baseCursor };
  }

  const last = baseCursor.lastAcceptedSequence;
  if (last !== null) {
    const expected = last + 1n;
    if (seq < expected) {
      anomalies.push({
        kind: 'OUT_OF_ORDER',
        observationId: observation.observationId,
        details: `sequence ${seq} precedes expected ${expected}`,
        detectedAt: now,
      });
      return { accepted: false, anomalies: Object.freeze(anomalies), nextCursor: baseCursor };
    }
    if (seq > expected) {
      anomalies.push({
        kind: 'MISSING_EVENT',
        observationId: observation.observationId,
        details: `gap between ${last} and ${seq}`,
        detectedAt: now,
      });
    }
  }

  const priorForAccount = priorObservations.filter(
    (row) => accountKey(row) === accountKey(observation) && row.currency === observation.currency,
  );
  const latest = priorForAccount[priorForAccount.length - 1];
  if (
    latest &&
    latest.reportedLedgerBalanceMinor !== observation.reportedLedgerBalanceMinor &&
    observation.attestationStatus === 'AUTHENTICATED'
  ) {
    const delta = observation.reportedLedgerBalanceMinor - latest.reportedLedgerBalanceMinor;
    if (delta < 0n && observation.reservedBalanceMinor === null) {
      anomalies.push({
        kind: 'UNEXPECTED_BALANCE_CHANGE',
        observationId: observation.observationId,
        details: `ledger balance decreased by ${(-delta).toString()} without reserved context`,
        detectedAt: now,
      });
    }
  }

  if (latest && latest.currency === observation.currency) {
    const sameBalances =
      latest.reportedLedgerBalanceMinor === observation.reportedLedgerBalanceMinor &&
      latest.reportedAvailableBalanceMinor === observation.reportedAvailableBalanceMinor;
    const sameSequence =
      observation.sourceEventSequence !== null &&
      latest.sourceEventSequence !== null &&
      observation.sourceEventSequence === latest.sourceEventSequence;
    const conflictingReplay = sameSequence && sameBalances === false;
  const divergentFingerprint =
      observation.sourceEventSequence !== null &&
      latest.sourceEventSequence !== null &&
      observation.sourceEventSequence < latest.sourceEventSequence &&
      sameBalances === false;
    if (
      (conflictingReplay || divergentFingerprint) &&
      observation.attestationStatus === 'AUTHENTICATED' &&
      latest.attestationStatus === 'AUTHENTICATED'
    ) {
      anomalies.push({
        kind: 'CONFLICTING_OBSERVATION',
        observationId: observation.observationId,
        details: `conflicts with ${latest.observationId}`,
        detectedAt: now,
      });
    }
  }

  const hasConflict = anomalies.some((a) => a.kind === 'CONFLICTING_OBSERVATION');
  const nextCursor: AccountSequenceCursor = {
    ...baseCursor,
    lastAcceptedSequence: seq,
    lastObservationId: observation.observationId,
    sequenceAssurance: observation.sequenceAssurance,
  };

  return {
    accepted: !hasConflict && !anomalies.some((a) => a.kind === 'UNSUPPORTED_CURRENCY'),
    anomalies: Object.freeze(anomalies),
    nextCursor,
  };
}

export function classifySequenceAssurance(level: SequenceAssuranceLevel): string {
  switch (level) {
    case 'RELIABLE_SEQUENCE':
      return 'Institution provides monotonic event sequencing';
    case 'WEAK_SEQUENCE':
      return 'Institution sequencing is best-effort; treat as weaker assurance';
    case 'SNAPSHOT_ONLY':
      return 'Institution provides snapshot reconciliation only';
    default:
      return 'unknown';
  }
}