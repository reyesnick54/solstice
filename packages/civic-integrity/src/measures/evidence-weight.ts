import type { UtcInstant } from '@solstice/domain';

import type { CorroborationResult } from '../evidence/observers.ts';
import { compareUtcInstant } from '../graph/time.ts';
import type { Claim } from '../status/status.ts';
import {
  activeDecisions,
  type ApproveEvidenceWeightsPayload,
  type BoardDecisionV1,
  type EvidenceWeightState,
} from './board.ts';
import { claimStatusAsOf } from './claim-status-read.ts';
import type { CommitmentObservationV1 } from './observations.ts';

export type LensEvidenceRules = Readonly<{
  readonly maxEvidenceAgeMs: bigint;
}>;

export type SourceRevisionSignal = Readonly<{
  readonly sourceId: string;
  readonly detectedAt: UtcInstant;
}>;

export function weightForEvidenceState(
  weightsDecision: BoardDecisionV1,
  state: EvidenceWeightState,
): bigint {
  if (weightsDecision.kind !== 'APPROVE_EVIDENCE_WEIGHTS') {
    throw new TypeError('expected APPROVE_EVIDENCE_WEIGHTS board decision');
  }
  const payload = weightsDecision.payload as ApproveEvidenceWeightsPayload;
  return payload.weights[state];
}

export function evidenceState(input: {
  readonly observation: CommitmentObservationV1;
  readonly claim: Claim;
  readonly asOf: UtcInstant;
  readonly corroboration: CorroborationResult | undefined;
  readonly snapshotRecordedAt: UtcInstant;
  readonly sourceRevisions: readonly SourceRevisionSignal[];
  readonly lensEvidenceRules: LensEvidenceRules;
}): EvidenceWeightState {
  const status = claimStatusAsOf(input.claim, input.asOf);
  if (status === 'CORROBORATED') {
    return 'CORROBORATED';
  }
  if (
    status === 'DISPUTED' ||
    status === 'OPEN' ||
    status === 'NEEDS_EVIDENCE' ||
    status === 'CHALLENGED' ||
    status === 'ABSTAINED' ||
    status === 'SUPERSEDED'
  ) {
    return 'HELD';
  }
  const staleRevision = input.sourceRevisions.some(
    (row) =>
      row.sourceId === input.observation.sourceId && compareUtcInstant(row.detectedAt, input.asOf) <= 0,
  );
  const ageMs = BigInt(Date.parse(input.asOf)) - BigInt(Date.parse(input.snapshotRecordedAt));
  if (staleRevision || ageMs > input.lensEvidenceRules.maxEvidenceAgeMs) {
    return 'HELD';
  }
  if (status === 'PROPOSED' || status === 'UNDER_VERIFICATION') {
    const corr = input.corroboration;
    if (corr !== undefined && corr.sourceId === input.observation.sourceId && corr.outcome === 'RECORDED') {
      return 'SOURCE_ATTESTED';
    }
    return 'SCHEMA_VALID';
  }
  return 'HELD';
}

export function evidenceWeightsInForce(
  decisions: readonly BoardDecisionV1[],
  asOf: UtcInstant,
): BoardDecisionV1 | undefined {
  const active = activeDecisions('APPROVE_EVIDENCE_WEIGHTS', decisions, asOf);
  if (active.length === 0) {
    return undefined;
  }
  return active[active.length - 1];
}