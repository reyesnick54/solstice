import type { UtcInstant } from '@solstice/domain';

import type { PredicateDirection, PredicateEvaluationKind } from '../graph/predicates/catalog-v2.ts';
import { predicateSemanticsForCommitment } from '../graph/predicates/catalog-v2.ts';
import type { CegCommitmentNode } from '../graph/nodes.ts';
import { compareUtcInstant } from '../graph/time.ts';
import type { CipBoardDecisionV1 } from './board/types.ts';
import { floorDiv } from './fixed-public.ts';
import type { EvidenceWeightState } from './board/types.ts';
import { evidenceState, type LensEvidenceRules, weightForEvidenceState, type SourceRevisionSignal } from './evidence-weight.ts';
import type { CommitmentObservationV1 } from './observations.ts';
import type { Claim } from '../status/status.ts';
import type { CorroborationResult } from '../evidence/observers.ts';

export type CommitmentEvaluationState = 'MEASURED' | 'NOT_DUE';

export type EvaluatedObservation = Readonly<{
  readonly observationId: string;
  readonly eligibility: 'ELIGIBLE' | 'LATE' | 'HELD_EXCLUDED';
  readonly evidenceState: EvidenceWeightState;
  readonly weight: bigint;
  readonly s?: 0 | 1;
  readonly valueMinor?: bigint;
}>;

export type CommitmentEvidenceSummary = Readonly<{
  readonly commitmentNodeId: string;
  readonly subjectNodeId: string;
  readonly direction: PredicateDirection;
  readonly kind: PredicateEvaluationKind;
  readonly tau: bigint;
  readonly state: CommitmentEvaluationState;
  readonly deadline: UtcInstant;
  readonly observations: readonly EvaluatedObservation[];
  readonly totalWeight: bigint;
  readonly weightedMeanMinor: bigint | null;
}>;

export type EvaluateCommitmentInput = Readonly<{
  readonly commitment: CegCommitmentNode;
  readonly asOf: UtcInstant;
  readonly graceDays: number;
  readonly weightsDecision: CipBoardDecisionV1;
  readonly lensEvidenceRules: LensEvidenceRules;
  readonly observations: readonly CommitmentObservationV1[];
  readonly claimsById: ReadonlyMap<string, Claim>;
  readonly corroborationBySourceId: ReadonlyMap<string, CorroborationResult>;
  readonly snapshotRecordedAtBySourceId: ReadonlyMap<string, UtcInstant>;
  readonly sourceRevisions: readonly SourceRevisionSignal[];
}>;

function addDaysUtc(instant: UtcInstant, days: number): UtcInstant {
  const ms = Date.parse(instant) + days * 86_400_000;
  return new Date(ms).toISOString() as UtcInstant;
}

function fulfillmentScore(
  direction: PredicateDirection,
  kind: PredicateEvaluationKind,
  tau: bigint,
  observed: CommitmentObservationV1['observed'],
): 0 | 1 {
  if (kind === 'OCCURRENCE') {
    return observed.kind === 'OCCURRENCE' && observed.occurred ? 1 : 0;
  }
  if (observed.kind !== 'QUANTITY') {
    return 0;
  }
  const x = observed.valueMinor;
  if (direction === 'FLOOR') {
    return x >= tau ? 1 : 0;
  }
  return x <= tau ? 1 : 0;
}

export function evaluateCommitment(input: EvaluateCommitmentInput): CommitmentEvidenceSummary {
  const { commitment, asOf } = input;
  const { direction, evaluationKind } = predicateSemanticsForCommitment(commitment.predicate);
  const deadlineEnd = addDaysUtc(commitment.deadline, input.graceDays);
  const due = compareUtcInstant(commitment.deadline, asOf) <= 0;
  const base = Object.freeze({
    commitmentNodeId: commitment.nodeId,
    subjectNodeId: commitment.subjectNodeId,
    direction,
    kind: evaluationKind,
    tau: commitment.targetValueMinor,
    deadline: commitment.deadline,
  });
  if (!due) {
    return Object.freeze({
      ...base,
      state: 'NOT_DUE',
      observations: Object.freeze([]),
      totalWeight: 0n,
      weightedMeanMinor: null,
    });
  }

  const graceEnd = compareUtcInstant(deadlineEnd, asOf) <= 0 ? asOf : deadlineEnd;
  const latestBySource = new Map<string, CommitmentObservationV1>();
  for (const obs of input.observations) {
    if (obs.commitmentNodeId !== commitment.nodeId) {
      continue;
    }
    if (evaluationKind === 'QUANTITY') {
      const prev = latestBySource.get(obs.sourceId);
      if (!prev || compareUtcInstant(obs.observedAt, prev.observedAt) > 0) {
        latestBySource.set(obs.sourceId, obs);
      }
    } else {
      latestBySource.set(obs.sourceId, obs);
    }
  }

  const observationRows: EvaluatedObservation[] = [];
  let totalWeight = 0n;
  let weightedSum = 0n;

  for (const obs of input.observations) {
    if (obs.commitmentNodeId !== commitment.nodeId) {
      continue;
    }
    const claim = input.claimsById.get(obs.claimId);
    if (!claim) {
      continue;
    }
    const isLatestQuantity =
      evaluationKind !== 'QUANTITY' || latestBySource.get(obs.sourceId)?.observationId === obs.observationId;
    if (!isLatestQuantity) {
      continue;
    }
    const late = compareUtcInstant(obs.observedAt, deadlineEnd) > 0;
    let eligibility: EvaluatedObservation['eligibility'] = late ? 'LATE' : 'ELIGIBLE';
    let observedForScore = obs.observed;
    if (late && evaluationKind === 'OCCURRENCE') {
      observedForScore = Object.freeze({ kind: 'OCCURRENCE', occurred: false });
      eligibility = 'ELIGIBLE';
    }
    if (late && evaluationKind === 'QUANTITY') {
      observationRows.push(
        Object.freeze({
          observationId: obs.observationId,
          eligibility: 'LATE',
          evidenceState: 'HELD',
          weight: 0n,
        }),
      );
      continue;
    }
    const evState = evidenceState({
      observation: obs,
      claim,
      asOf,
      corroboration: input.corroborationBySourceId.get(obs.sourceId),
      snapshotRecordedAt: input.snapshotRecordedAtBySourceId.get(obs.sourceId) ?? obs.recordedAt,
      sourceRevisions: input.sourceRevisions,
      lensEvidenceRules: input.lensEvidenceRules,
    });
    const weight = weightForEvidenceState(input.weightsDecision, evState);
    if (eligibility === 'ELIGIBLE' && evState !== 'HELD') {
      totalWeight += weight;
      if (evaluationKind === 'QUANTITY' && obs.observed.kind === 'QUANTITY') {
        weightedSum += obs.observed.valueMinor * weight;
      }
    }
    const s =
      evaluationKind === 'OCCURRENCE'
        ? fulfillmentScore(direction, evaluationKind, commitment.targetValueMinor, observedForScore)
        : fulfillmentScore(direction, evaluationKind, commitment.targetValueMinor, observedForScore);
    observationRows.push(
      Object.freeze({
        observationId: obs.observationId,
        eligibility,
        evidenceState: evState,
        weight,
        ...(evaluationKind === 'OCCURRENCE' ? { s } : {}),
        ...(evaluationKind === 'QUANTITY' && obs.observed.kind === 'QUANTITY'
          ? { valueMinor: obs.observed.valueMinor }
          : {}),
      }),
    );
  }

  const weightedMeanMinor =
    evaluationKind === 'QUANTITY' && totalWeight > 0n ? floorDiv(weightedSum, totalWeight) : null;

  observationRows.sort((a, b) => a.observationId.localeCompare(b.observationId));
  return Object.freeze({
    ...base,
    state: 'MEASURED',
    observations: Object.freeze(observationRows),
    totalWeight,
    weightedMeanMinor,
  });
}