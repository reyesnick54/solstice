import type { UtcInstant } from '@solstice/domain';

import { compareUtcInstant } from '../graph/time.ts';
import type { CegCommitmentNode } from '../graph/nodes.ts';
import { asKnown, type CegKnownGraph } from '../graph/conduct/projection.ts';
import { resolvePredicateDefinitionV2 } from '../graph/predicates/catalog.ts';
import { floorDiv } from '../verification/fixed.ts';
import type { ApproveEvidenceWeightsPayloadV1 } from './board/decisions.ts';
import { evidenceState, evidenceWeightQ32, type EvidenceStateInput, type SourceRevisionDetected } from './evidence-weight.ts';
import type { LensEvidenceRulesV1 } from './lens/spec.ts';
import type { CommitmentObservationV1 } from './observations.ts';
import type { Claim } from '../status/status.ts';
import type { CorroborationResult } from '../evidence/observers.ts';


export type CommitmentEvaluationDue = 'NOT_DUE' | 'DUE';

export type ObservationEvaluationRow = Readonly<{
  readonly observationId: string;
  readonly sourceId: string;
  readonly state: ReturnType<typeof evidenceState>;
  readonly weightQ32: bigint;
  readonly quantityMinor?: bigint;
  readonly occurrence?: 0n | 1n;
  readonly timing: 'ELIGIBLE' | 'LATE';
}>;

export type CommitmentEvidenceSummary = Readonly<{
  readonly commitmentNodeId: string;
  readonly subjectNodeId: string;
  readonly direction: 'FLOOR' | 'CEILING';
  readonly kind: 'QUANTITY' | 'OCCURRENCE';
  readonly targetTauMinor: bigint;
  readonly due: CommitmentEvaluationDue;
  readonly rows: readonly ObservationEvaluationRow[];
  readonly totalWeightQ32: bigint;
  readonly weightedMeanMinor: bigint | null;
  readonly coverageSufficient: boolean;
}>;

export type EvaluateCommitmentInput = Readonly<{
  readonly graph: CegKnownGraph;
  readonly commitmentNodeId: string;
  readonly asOf: UtcInstant;
  readonly weightsDecision: ApproveEvidenceWeightsPayloadV1;
  readonly lensEvidenceRules: LensEvidenceRulesV1;
  readonly observations: readonly CommitmentObservationV1[];
  readonly claimsById: ReadonlyMap<string, Claim>;
  readonly corroborationBySourceId?: ReadonlyMap<string, CorroborationResult>;
  readonly snapshotObservedAtBySourceId?: ReadonlyMap<string, UtcInstant>;
  readonly sourceRevisions?: readonly SourceRevisionDetected[];
}>;

export function evaluateCommitment(input: EvaluateCommitmentInput): CommitmentEvidenceSummary | undefined {
  const projected = asKnown(input.graph, input.asOf);
  let commitment: CegCommitmentNode | undefined;
  for (const node of projected.nodes.nodes.values()) {
    if (node.kind === 'COMMITMENT' && node.nodeId === input.commitmentNodeId) {
      commitment = node;
      break;
    }
  }
  if (!commitment) {
    return undefined;
  }
  const predicate = resolvePredicateDefinitionV2(commitment.predicate);
  if (!predicate) {
    return undefined;
  }
  const deadline = commitment.deadline;
  const due: CommitmentEvaluationDue =
    compareUtcInstant(deadline, input.asOf) > 0 ? 'NOT_DUE' : 'DUE';
  if (due === 'NOT_DUE') {
    return Object.freeze({
      commitmentNodeId: commitment.nodeId,
      subjectNodeId: commitment.subjectNodeId,
      direction: predicate.direction,
      kind: predicate.evaluationKind,
      targetTauMinor: commitment.targetValueMinor,
      due,
      rows: Object.freeze([]),
      totalWeightQ32: 0n,
      weightedMeanMinor: null,
      coverageSufficient: false,
    });
  }

  const graceEndMs = Date.parse(deadline) + Number(input.lensEvidenceRules.gracePeriodMs);
  const related = input.observations.filter((row) => row.commitmentNodeId === commitment.nodeId);

  const rows: ObservationEvaluationRow[] = [];
  const eligibleBySource = new Map<string, CommitmentObservationV1>();

  for (const obs of related) {
    const observedMs = Date.parse(obs.observedAt);
    const timing: 'ELIGIBLE' | 'LATE' = observedMs <= graceEndMs ? 'ELIGIBLE' : 'LATE';
    const claim = input.claimsById.get(obs.claimId);
    if (!claim) {
      continue;
    }
    const corroboration = input.corroborationBySourceId?.get(obs.sourceId);
    const stateInput: EvidenceStateInput = {
      observation: obs,
      claim,
      asOf: input.asOf,
      snapshotObservedAt:
        input.snapshotObservedAtBySourceId?.get(obs.sourceId) ?? obs.observedAt,
      lensEvidenceRules: input.lensEvidenceRules,
      ...(corroboration !== undefined ? { corroboration } : {}),
      ...(input.sourceRevisions !== undefined ? { sourceRevisions: input.sourceRevisions } : {}),
    };
    const state = evidenceState(stateInput);
    const weightQ32 = evidenceWeightQ32(state, input.weightsDecision);

    let quantityMinor: bigint | undefined;
    let occurrence: 0n | 1n | undefined;
    if (obs.observed.kind === 'QUANTITY') {
      quantityMinor = obs.observed.valueMinor;
    } else if (timing === 'LATE') {
      occurrence = 0n;
    } else {
      occurrence = obs.observed.occurred ? 1n : 0n;
    }

    rows.push(
      Object.freeze({
        observationId: obs.observationId,
        sourceId: obs.sourceId,
        state,
        weightQ32,
        timing,
        ...(quantityMinor !== undefined ? { quantityMinor } : {}),
        ...(occurrence !== undefined ? { occurrence } : {}),
      }),
    );

    if (timing === 'ELIGIBLE' && obs.observed.kind === 'QUANTITY') {
      const prev = eligibleBySource.get(obs.sourceId);
      if (prev === undefined || Date.parse(obs.observedAt) > Date.parse(prev.observedAt)) {
        eligibleBySource.set(obs.sourceId, obs);
      }
    }
  }

  let totalWeightQ32 = 0n;
  let weightedSum = 0n;
  for (const [, obs] of eligibleBySource) {
    const claim = input.claimsById.get(obs.claimId)!;
    const corroboration = input.corroborationBySourceId?.get(obs.sourceId);
    const stateInput: EvidenceStateInput = {
      observation: obs,
      claim,
      asOf: input.asOf,
      snapshotObservedAt:
        input.snapshotObservedAtBySourceId?.get(obs.sourceId) ?? obs.observedAt,
      lensEvidenceRules: input.lensEvidenceRules,
      ...(corroboration !== undefined ? { corroboration } : {}),
      ...(input.sourceRevisions !== undefined ? { sourceRevisions: input.sourceRevisions } : {}),
    };
    const state = evidenceState(stateInput);
    const weightQ32 = evidenceWeightQ32(state, input.weightsDecision);
    if (obs.observed.kind !== 'QUANTITY') {
      continue;
    }
    totalWeightQ32 += weightQ32;
    weightedSum += weightQ32 * obs.observed.valueMinor;
  }

  const coverageSufficient = totalWeightQ32 >= input.lensEvidenceRules.minCoverageWeightQ32;
  const weightedMeanMinor =
    predicate.evaluationKind === 'QUANTITY' && totalWeightQ32 > 0n && coverageSufficient
      ? floorDiv(weightedSum, totalWeightQ32)
      : null;

  return Object.freeze({
    commitmentNodeId: commitment.nodeId,
    subjectNodeId: commitment.subjectNodeId,
    direction: predicate.direction,
    kind: predicate.evaluationKind,
    targetTauMinor: commitment.targetValueMinor,
    due,
    rows: Object.freeze(rows),
    totalWeightQ32,
    weightedMeanMinor,
    coverageSufficient,
  });
}