import type { CivicSourceRegistry } from '../sources/registry.ts';
import { isCipSubjectKind } from '../subjects.ts';
import { ONE } from '../verification/fixed.ts';
import type { SkyreyPobvParameters } from '../verification/params.ts';
import type { BridgingMetricsV1, ClaimVerificationContextV1 } from '../verification/types.ts';
import { challengeWindowClear } from '../verification/challenge.ts';
import { workPackagePassesI3 } from './i3-scan.ts';
import type { GateConditionResults } from './decision.ts';

export type SourceRevisionAdmissionIndex = Readonly<{
  readonly revisionDigestBySnapshotId: ReadonlyMap<string, string>;
  readonly admittedRevisionDigestsBySource: ReadonlyMap<string, ReadonlySet<string>>;
}>;

export function evaluateC1(input: {
  readonly registry: CivicSourceRegistry;
  readonly sourceId: string;
  readonly citedSnapshotIds: readonly string[];
  readonly revisionIndex: SourceRevisionAdmissionIndex;
}): boolean {
  if (!input.registry.byId.has(input.sourceId)) {
    return false;
  }
  const admitted = input.revisionIndex.admittedRevisionDigestsBySource.get(input.sourceId);
  if (!admitted || admitted.size === 0) {
    return false;
  }
  for (const snapshotId of input.citedSnapshotIds) {
    const revision = input.revisionIndex.revisionDigestBySnapshotId.get(snapshotId);
    if (!revision || !admitted.has(revision)) {
      return false;
    }
  }
  return input.citedSnapshotIds.length > 0;
}

export function evaluateC2(subjectKind: string): boolean {
  return isCipSubjectKind(subjectKind);
}

export function evaluateC3(distinctNullifiers: bigint, params: SkyreyPobvParameters): boolean {
  return distinctNullifiers >= params.quorum;
}

export function evaluateC4Corroboration(metrics: BridgingMetricsV1, params: SkyreyPobvParameters): boolean {
  if (metrics.coordinationFlagged) {
    return false;
  }
  return (
    metrics.coreInterceptQ32 >= params.betaPlus &&
    metrics.weightedSupportQ32 >= params.theta &&
    metrics.supportingDispersionQ32 >= params.delta
  );
}

export function evaluateC4Disputed(metrics: BridgingMetricsV1, params: SkyreyPobvParameters): boolean {
  if (metrics.coordinationFlagged) {
    return false;
  }
  const opposeThreshold = ONE - params.theta;
  return (
    metrics.coreInterceptQ32 <= -params.betaPlus &&
    metrics.weightedSupportQ32 <= opposeThreshold &&
    metrics.opposingDispersionQ32 >= params.delta
  );
}

export function evaluateC5(
  context: ClaimVerificationContextV1,
  nowUtc: string,
  params: SkyreyPobvParameters,
): boolean {
  return challengeWindowClear(context, nowUtc, params);
}

export function evaluateC6(records: readonly Record<string, unknown>[]): boolean {
  return workPackagePassesI3(records);
}

export type GateOutcomeTarget = 'CORROBORATED' | 'DISPUTED' | 'OPEN' | 'NEEDS_EVIDENCE';

export function decideGateTarget(input: {
  readonly c1: boolean;
  readonly c2: boolean;
  readonly c3: boolean;
  readonly c5: boolean;
  readonly c6: boolean;
  readonly corroborationC4: boolean;
  readonly disputedC4: boolean;
}): GateOutcomeTarget {
  if (!input.c1) {
    return 'NEEDS_EVIDENCE';
  }
  const base = input.c1 && input.c2 && input.c3 && input.c5 && input.c6;
  if (base && input.corroborationC4) {
    return 'CORROBORATED';
  }
  if (base && input.disputedC4) {
    return 'DISPUTED';
  }
  return 'OPEN';
}

export function buildConditionResults(input: {
  readonly c1: boolean;
  readonly c2: boolean;
  readonly c3: boolean;
  readonly c4: boolean;
  readonly c5: boolean;
  readonly c6: boolean;
}): GateConditionResults {
  return Object.freeze({
    C1: input.c1,
    C2: input.c2,
    C3: input.c3,
    C4: input.c4,
    C5: input.c5,
    C6: input.c6,
  });
}