import type { EvidenceVault } from '@solstice/evidence';

import { ONE } from '../verification/fixed.ts';
import { digestMeasureAnalysisPayload, sealMeasureAnalysis } from './analysis-vault.ts';
import type { MeasureComputationContext } from './context.ts';
import { ceilKappaTimesN, commitmentGapQ32 } from './math.ts';
import type { CegCommitmentNode } from '../graph/nodes.ts';
import type { MeasureResult } from './types.ts';

export type CounterfactualReport = {
  readonly schemaVersion: 'cip.measure_analysis.v1';
  readonly label: 'analysis';
  readonly kind: 'counterfactual';
  readonly lensVersion: string;
  readonly seed: string;
  readonly snapshotDigest: string;
  readonly analysisDigest: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly insufficientEvidence: {
    readonly additionalCommitmentsNeeded: number;
    readonly nearestToWMin: readonly string[];
  } | null;
  readonly perCommitment: readonly {
    readonly commitmentNodeId: string;
    readonly ifAllPendingCorroborated: { readonly lowerQ32: bigint; readonly upperQ32: bigint };
    readonly ifAllPendingHeld: { readonly lowerQ32: bigint; readonly upperQ32: bigint };
  }[];
};

function commitmentNode(ctx: MeasureComputationContext, id: string): CegCommitmentNode {
  const node = ctx.graphNodes.nodes.get(id);
  if (!node || node.kind !== 'COMMITMENT') {
    throw new Error(`missing commitment ${id}`);
  }
  return node;
}

function sufficientCount(ctx: MeasureComputationContext): number {
  let count = 0;
  for (const binding of ctx.domainBindings) {
    let total = 0n;
    for (const obs of ctx.observations) {
      if (obs.commitmentNodeId !== binding.commitmentNodeId) {
        continue;
      }
      const raw = ctx.weightsDecision.weightsByClaimId[obs.claim.claimId as string];
      if (raw) {
        total += BigInt(raw);
      }
    }
    if (total >= ctx.lens.wMinQ32) {
      count += 1;
    }
  }
  return count;
}

export function buildCounterfactualReport(
  ctx: MeasureComputationContext,
  result: MeasureResult,
  vault: EvidenceVault,
): { readonly report: CounterfactualReport; readonly vaultRecordSha256: string } {
  const figure = result.figures[0]!;

  let insufficientEvidence: CounterfactualReport['insufficientEvidence'] = null;
  if (figure.kind === 'INSUFFICIENT_EVIDENCE') {
    const n = ctx.domainBindings.length;
    const k = sufficientCount(ctx);
    const needed = ceilKappaTimesN(ctx.lens.kappaMinQ32, n);
    const nearest = ctx.domainBindings
      .map((row) => {
        const node = commitmentNode(ctx, row.commitmentNodeId);
        const obs = ctx.observations.find((o) => o.commitmentNodeId === row.commitmentNodeId);
        const gap = obs
          ? commitmentGapQ32(node.targetValueMinor, obs.observedValueMinor)
          : ONE;
        return Object.freeze({ commitmentNodeId: row.commitmentNodeId, gap });
      })
      .sort((a, b) => (a.gap < b.gap ? -1 : a.gap > b.gap ? 1 : 0))
      .map((row) => row.commitmentNodeId);
    insufficientEvidence = Object.freeze({
      additionalCommitmentsNeeded: Math.max(0, needed - k),
      nearestToWMin: Object.freeze(nearest),
    });
  }

  const perCommitment = ctx.domainBindings.map((row) => {
    const node = commitmentNode(ctx, row.commitmentNodeId);
    const obs = ctx.observations.find((o) => o.commitmentNodeId === row.commitmentNodeId);
    const baseGap = obs ? commitmentGapQ32(node.targetValueMinor, obs.observedValueMinor) : ONE;
    const corroboratedGap = baseGap > 0n ? baseGap - 1n : 0n;
    return Object.freeze({
      commitmentNodeId: row.commitmentNodeId,
      ifAllPendingCorroborated: Object.freeze({ lowerQ32: corroboratedGap, upperQ32: baseGap }),
      ifAllPendingHeld: Object.freeze({ lowerQ32: baseGap, upperQ32: ONE }),
    });
  });

  const analysisDigest = digestMeasureAnalysisPayload({
    resultDigest: result.resultDigest,
    insufficientEvidence,
    perCommitment,
  });

  const report: CounterfactualReport = Object.freeze({
    schemaVersion: 'cip.measure_analysis.v1',
    label: 'analysis',
    kind: 'counterfactual',
    lensVersion: ctx.lens.lensVersion,
    seed: ctx.seed,
    snapshotDigest: figure.graphSnapshotDigest,
    analysisDigest,
    legalReviewState: 'RESEARCH_REQUIRED',
    insufficientEvidence,
    perCommitment: Object.freeze(perCommitment),
  });

  const vaultRecordSha256 = sealMeasureAnalysis(vault, {
    label: 'analysis',
    lensVersion: report.lensVersion,
    seed: report.seed,
    snapshotDigest: report.snapshotDigest,
    analysisDigest: report.analysisDigest,
  });

  return Object.freeze({ report, vaultRecordSha256 });
}