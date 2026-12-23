import type { UtcInstant } from '@solstice/domain';

import type { CorroborationResult } from '../evidence/observers.ts';
import { claimStatusAsOf } from '../status/read.ts';
import type { Claim, ClaimStatus } from '../status/status.ts';
import type { ApproveEvidenceWeightsPayloadV1, CommitmentEvidenceState } from './board/decisions.ts';
import type { CommitmentObservationV1 } from './observations.ts';
import type { LensEvidenceRulesV1 } from './lens/spec.ts';

const HELD_STATUSES: ReadonlySet<ClaimStatus> = new Set([
  'DISPUTED',
  'OPEN',
  'NEEDS_EVIDENCE',
  'CHALLENGED',
  'ABSTAINED',
  'SUPERSEDED',
]);

export type SourceRevisionDetected = Readonly<{
  readonly sourceId: string;
  readonly detectedAt: UtcInstant;
}>;

export type EvidenceStateInput = Readonly<{
  readonly observation: CommitmentObservationV1;
  readonly claim: Claim;
  readonly asOf: UtcInstant;
  readonly snapshotObservedAt: UtcInstant;
  readonly corroboration?: CorroborationResult;
  readonly sourceRevisions?: readonly SourceRevisionDetected[];
  readonly lensEvidenceRules: LensEvidenceRulesV1;
}>;

export function evidenceIsStale(input: EvidenceStateInput): boolean {
  const ageMs = BigInt(Date.parse(input.asOf) - Date.parse(input.snapshotObservedAt));
  if (ageMs > input.lensEvidenceRules.maxEvidenceAgeMs) {
    return true;
  }
  for (const revision of input.sourceRevisions ?? []) {
    if (
      revision.sourceId === input.observation.sourceId &&
      Date.parse(revision.detectedAt) <= Date.parse(input.asOf) &&
      Date.parse(revision.detectedAt) > Date.parse(input.snapshotObservedAt)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Evidence state for weighting (read-only: status machine + observer corroboration).
 */
export function evidenceState(input: EvidenceStateInput): CommitmentEvidenceState {
  if (evidenceIsStale(input)) {
    return 'HELD';
  }
  const status = claimStatusAsOf(input.claim, input.asOf);
  if (HELD_STATUSES.has(status)) {
    return 'HELD';
  }
  if (status === 'CORROBORATED') {
    return 'CORROBORATED';
  }
  if (status === 'PROPOSED' || status === 'UNDER_VERIFICATION') {
    if (input.corroboration?.outcome === 'RECORDED') {
      return 'SOURCE_ATTESTED';
    }
    return 'SCHEMA_VALID';
  }
  return 'HELD';
}

export function evidenceWeightQ32(
  state: CommitmentEvidenceState,
  weightsDecision: ApproveEvidenceWeightsPayloadV1,
): bigint {
  return weightsDecision.weightsQ32[state];
}