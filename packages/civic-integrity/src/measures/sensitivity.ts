import { q } from '../verification/fixed.ts';
import { digestMeasureAnalysisPayload, sealMeasureAnalysis, type MeasureAnalysisSeal } from './analysis-vault.ts';
import type { EvidenceVault } from '@solstice/evidence';
import type { MeasureComputationContext } from './context.ts';
import { computeDomainFigure, computeMeasureResult } from './compute.ts';
import type { LensSpec } from './lens.ts';
import type { DomainMeasureFigure, MeasureResult } from './types.ts';

export type LeaveOneOutRow = {
  readonly commitmentNodeId: string;
  readonly deltaP50Q32: bigint;
  readonly deltaWidthQ32: bigint;
};

export type SensitivityReport = MeasureAnalysisSeal & {
  readonly kind: 'sensitivity';
  readonly leaveOneCommitmentOut: readonly LeaveOneOutRow[];
  readonly leaveOneSourceOut: readonly LeaveOneOutRow[];
  readonly evidenceWeightSensitivity: readonly {
    readonly weightsDecisionId: string;
    readonly p50Q32: bigint;
  }[];
  readonly thresholdSensitivity: readonly {
    readonly label: string;
    readonly kappaMinQ32: bigint;
    readonly figureKind: DomainMeasureFigure['kind'];
  }[];
  readonly seedStability: {
    readonly maxP50SpreadQ32: bigint;
    readonly toleranceQ32: bigint;
    readonly stable: boolean;
  };
};

function seedBytes(base: string, suffix: string): Uint8Array {
  return Uint8Array.from(Buffer.concat([encodeString(base), encodeString(suffix)]));
}

function domainKey(ctx: MeasureComputationContext): { domainId: string; subjectId: string } {
  const binding = ctx.domainBindings[0];
  if (!binding) {
    throw new Error('fixture requires domain binding');
  }
  return { domainId: binding.policyDomainId, subjectId: binding.subjectId };
}

function intervalWidth(figure: DomainMeasureFigure): bigint {
  if (!figure.interval) {
    return 0n;
  }
  return figure.interval.p95Q32 - figure.interval.p05Q32;
}

export function buildSensitivityReport(
  ctx: MeasureComputationContext,
  result: MeasureResult,
  vault: EvidenceVault,
): { readonly report: SensitivityReport; readonly vaultRecordSha256: string } {
  const baseline = result.figures[0]!;
  const { domainId, subjectId } = domainKey(ctx);
  const baselineP50 = baseline.interval?.p50Q32 ?? 0n;
  const baselineWidth = intervalWidth(baseline);

  const sufficient = ctx.domainBindings.filter((binding) =>
    ctx.observations.some((obs) => obs.commitmentNodeId === binding.commitmentNodeId),
  );

  const leaveOneCommitmentOut: LeaveOneOutRow[] = [];
  for (const binding of sufficient) {
    const trimmed = Object.freeze({
      ...ctx,
      domainBindings: Object.freeze(ctx.domainBindings.filter((row) => row.commitmentNodeId !== binding.commitmentNodeId)),
      observations: Object.freeze(
        ctx.observations.filter((row) => row.commitmentNodeId !== binding.commitmentNodeId),
      ),
    });
    const figure = computeDomainFigure(trimmed, domainId, subjectId);
    leaveOneCommitmentOut.push(
      Object.freeze({
        commitmentNodeId: binding.commitmentNodeId,
        deltaP50Q32: (figure.interval?.p50Q32 ?? 0n) - baselineP50,
        deltaWidthQ32: intervalWidth(figure) - baselineWidth,
      }),
    );
  }

  const leaveOneSourceOut: LeaveOneOutRow[] = [];
  const sourceIds = [...new Set(ctx.observations.map((row) => row.sourceId))];
  for (const sourceId of sourceIds) {
    const trimmed = Object.freeze({
      ...ctx,
      observations: Object.freeze(ctx.observations.filter((row) => row.sourceId !== sourceId)),
    });
    const figure = computeDomainFigure(trimmed, domainId, subjectId);
    leaveOneSourceOut.push(
      Object.freeze({
        commitmentNodeId: sourceId,
        deltaP50Q32: (figure.interval?.p50Q32 ?? 0n) - baselineP50,
        deltaWidthQ32: intervalWidth(figure) - baselineWidth,
      }),
    );
  }

  const evidenceWeightSensitivity = ctx.lens.sensitivityWeightDecisionIds.map((id) => {
    const altWeights =
      ctx.boardDecisions.find(
        (row) => row.decisionKind === 'EVIDENCE_WEIGHTS' && row.weightsDecisionId === id,
      ) ?? ctx.weightsDecision;
    const altCtx = Object.freeze({
      ...ctx,
      weightsDecision: altWeights.decisionKind === 'EVIDENCE_WEIGHTS' ? altWeights : ctx.weightsDecision,
    });
    const figure = computeDomainFigure(altCtx, domainId, subjectId);
    return Object.freeze({
      weightsDecisionId: id,
      p50Q32: figure.interval?.p50Q32 ?? 0n,
    });
  });

  const thresholdSensitivity = [
    Object.freeze({ label: 'kappa_min_minus_0_10', offset: -q(10n, 100n) }),
    Object.freeze({ label: 'kappa_min_plus_0_10', offset: q(10n, 100n) }),
  ].map((row) => {
    const lens: LensSpec = Object.freeze({
      ...ctx.lens,
      kappaMinQ32: ctx.lens.kappaMinQ32 + row.offset,
    });
    const altCtx = Object.freeze({ ...ctx, lens });
    const figure = computeDomainFigure(altCtx, domainId, subjectId);
    return Object.freeze({
      label: row.label,
      kappaMinQ32: lens.kappaMinQ32,
      figureKind: figure.kind,
    });
  });

  const p50s: bigint[] = [];
  for (let k = 0; k < ctx.lens.seedStabilityK; k++) {
    const altCtx = Object.freeze({ ...ctx, seed: `${ctx.seed}:${k}` });
    const rerun = computeMeasureResult(altCtx);
    p50s.push(rerun.figures[0]?.interval?.p50Q32 ?? 0n);
  }
  const min = p50s.reduce((a, b) => (a < b ? a : b));
  const max = p50s.reduce((a, b) => (a > b ? a : b));
  const spread = max - min;

  const analysisDigest = digestMeasureAnalysisPayload({
    resultDigest: result.resultDigest,
    leaveOneCommitmentOut,
    leaveOneSourceOut,
  });

  const report: SensitivityReport = Object.freeze({
    schemaVersion: 'cip.measure_analysis.v1',
    label: 'analysis',
    kind: 'sensitivity',
    lensVersion: ctx.lens.lensVersion,
    seed: ctx.seed,
    snapshotDigest: baseline.graphSnapshotDigest,
    analysisDigest,
    legalReviewState: 'RESEARCH_REQUIRED',
    leaveOneCommitmentOut: Object.freeze(leaveOneCommitmentOut),
    leaveOneSourceOut: Object.freeze(leaveOneSourceOut),
    evidenceWeightSensitivity: Object.freeze(evidenceWeightSensitivity),
    thresholdSensitivity: Object.freeze(thresholdSensitivity),
    seedStability: Object.freeze({
      maxP50SpreadQ32: spread,
      toleranceQ32: ctx.lens.seedSpreadToleranceQ32,
      stable: spread <= ctx.lens.seedSpreadToleranceQ32,
    }),
  });

  const vaultRecordSha256 = sealMeasureAnalysis(vault, {
    lensVersion: report.lensVersion,
    seed: report.seed,
    snapshotDigest: report.snapshotDigest,
    analysisDigest: report.analysisDigest,
  });

  return Object.freeze({ report, vaultRecordSha256 });
}