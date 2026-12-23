import type { UtcInstant } from '@solstice/domain';

import type { CegKnownGraph } from '../graph/conduct/projection.ts';
import { buildCegGraphSnapshot } from '../graph/query.ts';
import type { Claim } from '../status/status.ts';
import { runBayesC2gV1 } from './c2g/bayes-v1.ts';
import { buildC2gCommitmentRows, coverageQ32ForRows, measureReplaySeed } from './c2g/commitment-rows.ts';
import { compareCodeUnits } from './common.ts';
import type { CivicPolicyDomainId } from './domains.ts';
import type { LensComparison, LensDisagreement, MeasureResult } from './types.ts';
import { publishableLensesFor, type LensRegistrySnapshot } from './lens/board.ts';

export function computeLensDisagreement(results: readonly MeasureResult[]): LensDisagreement {
  if (results.length < 2) {
    return Object.freeze({
      intervalsOverlap: true,
      medianGapDifferenceQ32: 0n,
      coverageDifferenceQ32: 0n,
      outcomeStatesDiffer: false,
    });
  }
  const a = results[0];
  const b = results[1];
  if (!a || !b) {
    return Object.freeze({
      intervalsOverlap: true,
      medianGapDifferenceQ32: 0n,
      coverageDifferenceQ32: 0n,
      outcomeStatesDiffer: false,
    });
  }
  const overlap =
    a.gapInterval !== null &&
    b.gapInterval !== null &&
    a.gapInterval.p5Q32 <= b.gapInterval.p95Q32 &&
    b.gapInterval.p5Q32 <= a.gapInterval.p95Q32;
  const medianGapDifferenceQ32 =
    a.gapInterval && b.gapInterval ? (a.gapInterval.p50Q32 > b.gapInterval.p50Q32 ? a.gapInterval.p50Q32 - b.gapInterval.p50Q32 : b.gapInterval.p50Q32 - a.gapInterval.p50Q32) : null;
  const coverageDifferenceQ32 = a.coverageQ32 > b.coverageQ32 ? a.coverageQ32 - b.coverageQ32 : b.coverageQ32 - a.coverageQ32;
  const outcomeStatesDiffer = a.outcomeState !== b.outcomeState;
  return Object.freeze({
    intervalsOverlap: Boolean(overlap),
    medianGapDifferenceQ32,
    coverageDifferenceQ32,
    outcomeStatesDiffer,
  });
}

export function runMeasures(input: {
  readonly graph: CegKnownGraph;
  readonly subjectNodeId: string;
  readonly asOf: UtcInstant;
  readonly registry: LensRegistrySnapshot;
  readonly claimsByNodeId: ReadonlyMap<string, Claim>;
}): readonly LensComparison[] {
  const snapshot = buildCegGraphSnapshot({
    mode: 'asKnown',
    at: input.asOf,
    nodes: [...input.graph.nodes.nodes.values()],
    edges: [...input.graph.edges.edges.values()],
  });
  const graphDigest = snapshot.digest;
  const domains = new Set<CivicPolicyDomainId>();
  for (const node of input.graph.nodes.nodes.values()) {
    if (node.kind === 'COMMITMENT' && node.subjectNodeId === input.subjectNodeId && node.scope.includes('cip.domain.')) {
      const match = /cip\.domain\.[a-z_]+\.v1/.exec(node.scope);
      if (match) {
        domains.add(match[0] as CivicPolicyDomainId);
      }
    }
  }
  const comparisons: LensComparison[] = [];
  for (const domainId of [...domains].sort(compareCodeUnits)) {
    const lenses = publishableLensesFor(input.registry, domainId);
    const results: MeasureResult[] = [];
    for (const lens of lenses) {
      const rows = buildC2gCommitmentRows({
        graph: input.graph,
        subjectNodeId: input.subjectNodeId,
        policyDomainId: domainId,
        asOf: input.asOf,
        weights: lens.evidenceWeights,
        graceDays: lens.parameters.kind === 'BAYES_C2G_V1' ? lens.parameters.graceDays : 0,
        claimsByNodeId: input.claimsByNodeId,
      });
      const coverageQ32 = coverageQ32ForRows(rows);
      const replaySeedBytes = measureReplaySeed({
        lensId: lens.lensId,
        policyDomainId: domainId,
        subjectNodeId: input.subjectNodeId,
        graphSnapshotDigest: graphDigest,
      });
      let gapInterval: MeasureResult['gapInterval'] = null;
      let outcomeState: MeasureResult['outcomeState'] = 'INSUFFICIENT_EVIDENCE';
      if (lens.parameters.kind === 'BAYES_C2G_V1') {
        const bayes = runBayesC2gV1({
          rows,
          coverageQ32,
          alpha0: lens.parameters.alpha0,
          beta0: lens.parameters.beta0,
          s0Q32: lens.parameters.s0Q32,
          drawCount: lens.parameters.drawCount,
          rngSeed: replaySeedBytes,
        });
        if (bayes.interval) {
          gapInterval = bayes.interval;
          outcomeState = 'MEASURED';
        }
      }
      results.push(
        Object.freeze({
          lensId: lens.lensId,
          lensVersion: lens.lensVersion,
          subjectNodeId: input.subjectNodeId,
          policyDomainId: domainId,
          asOf: input.asOf,
          outcomeState,
          gapInterval,
          coverageQ32,
          replaySeed: Buffer.from(replaySeedBytes).toString('hex'),
          graphSnapshotDigest: graphDigest,
          boardDecisionRefs: Object.freeze([lens.approvalDecisionRef, lens.evidenceWeights.decisionRef]),
          lensParameterSetId: lens.parameterSetId,
        }),
      );
    }
    results.sort((a, b) => compareCodeUnits(a.lensId, b.lensId));
    const disagreement = computeLensDisagreement(results);
    const flagged = !disagreement.intervalsOverlap || disagreement.outcomeStatesDiffer;
    comparisons.push(
      Object.freeze({
        subjectNodeId: input.subjectNodeId,
        policyDomainId: domainId,
        asOf: input.asOf,
        results: Object.freeze(results),
        disagreement,
        flagged,
      }),
    );
  }
  return Object.freeze(comparisons.sort((a, b) => compareCodeUnits(a.policyDomainId, b.policyDomainId)));
}