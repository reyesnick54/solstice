import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import { asAccountStateVersionId } from './ids.ts';
import { ATLAS_CLT_POLICY_VERSION } from './taxonomy.ts';
import type {
  AccountStateClassification,
  AtlasReconciliationStatus,
  AttestationStatus,
} from './taxonomy.ts';
import type {
  InstitutionalAccountState,
  InstitutionalFinancialObservation,
  SequenceAnomaly,
} from './clt-types.ts';

const STALE_AFTER_MS = 86_400_000 * 2;

export type ProjectionInput = {
  readonly observation: InstitutionalFinancialObservation;
  readonly priorState: InstitutionalAccountState | undefined;
  readonly anomalies: readonly SequenceAnomaly[];
  readonly now: UtcInstant;
  readonly nextStateVersion: number;
};

export function projectAccountState(input: ProjectionInput): InstitutionalAccountState {
  const { observation, priorState, anomalies, now, nextStateVersion } = input;
  const classification = classifyState({
    observation,
    priorState,
    anomalies,
    now,
  });
  const reconciliationStatus = deriveReconciliationStatus(observation, anomalies, classification);
  return Object.freeze({
    institutionId: observation.institutionId,
    tenantId: observation.tenantId,
    pseudonymousAccountRef: observation.pseudonymousAccountRef,
    currency: observation.currency,
    reportedLedgerBalanceMinor: observation.reportedLedgerBalanceMinor,
    reportedAvailableBalanceMinor: observation.reportedAvailableBalanceMinor,
    reservedBalanceMinor: observation.reservedBalanceMinor,
    restrictedBalanceMinor: observation.restrictedBalanceMinor,
    sourceEventSequence: observation.sourceEventSequence,
    sourceTimestamp: observation.sourceTimestamp,
    observationTimestamp: observation.ingestedAt,
    sourceEvidenceRef: observation.sourceEvidenceRef,
    attestationStatus: observation.attestationStatus,
    reconciliationStatus,
    policyVersion: ATLAS_CLT_POLICY_VERSION,
    stateVersion: nextStateVersion,
    classification,
    sequenceAssurance: observation.sequenceAssurance,
    observationId: observation.observationId,
    stateVersionId: asAccountStateVersionId(`asv_${randomUUID()}`),
  });
}

function classifyState(input: {
  readonly observation: InstitutionalFinancialObservation;
  readonly priorState: InstitutionalAccountState | undefined;
  readonly anomalies: readonly SequenceAnomaly[];
  readonly now: UtcInstant;
}): AccountStateClassification {
  const { observation, priorState, anomalies, now } = input;
  const ageMs = Date.parse(now) - Date.parse(observation.sourceTimestamp);
  const stale = ageMs > STALE_AFTER_MS;

  if (observation.attestationStatus === 'REJECTED' || observation.attestationStatus === 'UNKNOWN') {
    return 'UNAVAILABLE';
  }
  if (anomalies.some((a) => a.kind === 'UNSUPPORTED_CURRENCY')) {
    return 'UNAVAILABLE';
  }
  if (anomalies.some((a) => a.kind === 'CONFLICTING_OBSERVATION')) {
    if (priorState?.classification === 'VERIFIED') {
      return 'CONFLICTED';
    }
    return 'CONFLICTED';
  }
  if (observation.sequenceAssurance !== 'RELIABLE_SEQUENCE') {
    return stale ? 'STALE' : 'RECONCILIATION_PENDING';
  }
  if (observation.attestationStatus === 'PENDING') {
    return 'UNVERIFIED';
  }
  if (anomalies.some((a) => a.kind === 'MISSING_EVENT' || a.kind === 'OUT_OF_ORDER')) {
    return 'INCOMPLETE';
  }
  if (observation.restrictedBalanceMinor !== null && observation.restrictedBalanceMinor > 0n) {
    return stale ? 'STALE' : 'RESTRICTED';
  }
  if (stale) {
    return 'STALE';
  }
  if (observation.attestationStatus === 'AUTHENTICATED') {
    return 'VERIFIED';
  }
  return 'UNVERIFIED';
}

function deriveReconciliationStatus(
  observation: InstitutionalFinancialObservation,
  anomalies: readonly SequenceAnomaly[],
  classification: AccountStateClassification,
): AtlasReconciliationStatus {
  if (observation.sequenceAssurance === 'SNAPSHOT_ONLY' || observation.sequenceAssurance === 'WEAK_SEQUENCE') {
    return 'SNAPSHOT_REQUIRED';
  }
  if (anomalies.some((a) => a.kind === 'CONFLICTING_OBSERVATION')) {
    return 'MISMATCH';
  }
  if (classification === 'VERIFIED' || classification === 'RESTRICTED') {
    return 'MATCHED';
  }
  if (classification === 'RECONCILIATION_PENDING' || classification === 'INCOMPLETE') {
    return 'PENDING';
  }
  return 'NOT_STARTED';
}

/** Verified state cannot be silently replaced by a conflicted projection. */
export function shouldApplyProjection(
  prior: InstitutionalAccountState | undefined,
  next: InstitutionalAccountState,
): boolean {
  if (!prior) {
    return true;
  }
  if (prior.classification === 'VERIFIED' && next.classification === 'CONFLICTED') {
    return false;
  }
  if (prior.classification === 'VERIFIED' && next.stateVersion <= prior.stateVersion) {
    return false;
  }
  return true;
}

export function attestationRank(status: AttestationStatus): number {
  switch (status) {
    case 'AUTHENTICATED':
      return 3;
    case 'PENDING':
      return 2;
    case 'UNKNOWN':
      return 1;
    case 'REJECTED':
      return 0;
    default:
      return 0;
  }
}