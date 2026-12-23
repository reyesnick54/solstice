import { encodeString } from '@solstice/sunrey-chain/blocks';

import { asKnown } from '../graph/query.ts';
import type { CegCommitmentNode } from '../graph/nodes.ts';
import { DetRng, ONE } from '../verification/fixed.ts';
import { digestBoardDecision } from './board-decisions.ts';
import type { MeasureComputationContext } from './context.ts';
import { digestMeasureResult } from './digest.ts';
import { ceilKappaTimesN, commitmentGapQ32, coverageQ32, weightedMeanGapQ32 } from './math.ts';
import { percentileFromSorted } from './percentiles.ts';
import type { DomainMeasureFigure, GapIntervalQ32, MeasureResult, PolicyDomainId } from './types.ts';

function seedBytes(base: string, suffix = ''): Uint8Array {
  return Uint8Array.from(Buffer.concat([encodeString(base), encodeString(suffix)]));
}

function parseWeightQ32(weights: Readonly<Record<string, string>>, claimId: string): bigint {
  const raw = weights[claimId];
  if (!raw) {
    return 0n;
  }
  return BigInt(raw);
}

function commitmentNode(store: MeasureComputationContext['graphNodes'], id: string): CegCommitmentNode {
  const node = store.nodes.get(id);
  if (!node || node.kind !== 'COMMITMENT') {
    throw new Error(`missing commitment node ${id}`);
  }
  return node;
}

function sufficientWeight(totalWeightQ32: bigint, wMinQ32: bigint): boolean {
  return totalWeightQ32 >= wMinQ32;
}

type CommitmentSample = {
  readonly commitmentNodeId: string;
  readonly gapQ32: bigint;
  readonly weightQ32: bigint;
  readonly sufficient: boolean;
};

function commitmentSamples(
  ctx: MeasureComputationContext,
  domainId: PolicyDomainId,
  subjectId: string,
): readonly CommitmentSample[] {
  const bindings = ctx.domainBindings.filter(
    (row) => row.policyDomainId === domainId && row.subjectId === subjectId,
  );
  const samples: CommitmentSample[] = [];
  for (const binding of bindings) {
    const commitment = commitmentNode(ctx.graphNodes, binding.commitmentNodeId);
    const obs = ctx.observations.filter((row) => row.commitmentNodeId === binding.commitmentNodeId);
    let totalW = 0n;
    for (const row of obs) {
      const w = parseWeightQ32(ctx.weightsDecision.weightsByClaimId, row.claim.claimId as string);
      if (w <= 0n) {
        continue;
      }
      totalW += w;
    }
    const gapQ32 =
      totalW > 0n
        ? weightedMeanGapQ32(
            obs.map((row) =>
              commitmentGapQ32(commitment.targetValueMinor, row.observedValueMinor),
            ),
            obs.map((row) => parseWeightQ32(ctx.weightsDecision.weightsByClaimId, row.claim.claimId as string)),
          )
        : ONE;
    const sufficient = sufficientWeight(totalW, ctx.lens.wMinQ32);
    samples.push(
      Object.freeze({
        commitmentNodeId: binding.commitmentNodeId,
        gapQ32: sufficient ? gapQ32 : ONE,
        weightQ32: totalW,
        sufficient,
      }),
    );
  }
  return Object.freeze(samples);
}

function bootstrapInterval(
  ctx: MeasureComputationContext,
  sufficientSamples: readonly CommitmentSample[],
): GapIntervalQ32 {
  const gaps = sufficientSamples.map((row) => row.gapQ32);
  const weights = sufficientSamples.map((row) => (row.weightQ32 > 0n ? row.weightQ32 : ONE));
  const draws: bigint[] = [];
  const rng = new DetRng('cip.measure.bootstrap.v1', seedBytes(ctx.seed, ctx.lens.lensVersion));
  const n = gaps.length;
  for (let i = 0; i < ctx.lens.bootstrapDraws; i++) {
    const resampledGaps: bigint[] = [];
    const resampledWeights: bigint[] = [];
    for (let j = 0; j < n; j++) {
      const idx = Number(rng.below(BigInt(n)));
      resampledGaps.push(gaps[idx]!);
      resampledWeights.push(weights[idx]!);
    }
    draws.push(weightedMeanGapQ32(resampledGaps, resampledWeights));
  }
  draws.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return Object.freeze({
    p05Q32: percentileFromSorted(draws, 5),
    p50Q32: percentileFromSorted(draws, 50),
    p95Q32: percentileFromSorted(draws, 95),
  });
}

function seedStability(
  ctx: MeasureComputationContext,
  sufficientSamples: readonly CommitmentSample[],
): 'STABLE' | 'UNSTABLE' {
  const gaps = sufficientSamples.map((row) => row.gapQ32);
  const weights = sufficientSamples.map((row) => (row.weightQ32 > 0n ? row.weightQ32 : ONE));
  const p50s: bigint[] = [];
  for (let k = 0; k < ctx.lens.seedStabilityK; k++) {
    const altSeed = `${ctx.seed}:${k}`;
    const rng = new DetRng('cip.measure.bootstrap.v1', seedBytes(altSeed, ctx.lens.lensVersion));
    const n = gaps.length;
    const draws: bigint[] = [];
    for (let i = 0; i < ctx.lens.bootstrapDraws; i++) {
      const resampledGaps: bigint[] = [];
      const resampledWeights: bigint[] = [];
      for (let j = 0; j < n; j++) {
        const idx = Number(rng.below(BigInt(n)));
        resampledGaps.push(gaps[idx]!);
        resampledWeights.push(weights[idx]!);
      }
      draws.push(weightedMeanGapQ32(resampledGaps, resampledWeights));
    }
    draws.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    p50s.push(percentileFromSorted(draws, 50));
  }
  const min = p50s.reduce((a, b) => (a < b ? a : b));
  const max = p50s.reduce((a, b) => (a > b ? a : b));
  return max - min > ctx.lens.seedSpreadToleranceQ32 ? 'UNSTABLE' : 'STABLE';
}

export function computeDomainFigure(
  ctx: MeasureComputationContext,
  domainId: PolicyDomainId,
  subjectId: string,
): DomainMeasureFigure {
  const snapshot = asKnown(
    [...ctx.graphNodes.nodes.values()],
    [...ctx.graphEdges.edges.values()],
    ctx.asOf,
  );
  const samples = commitmentSamples(ctx, domainId, subjectId);
  const total = samples.length;
  const sufficient = samples.filter((row) => row.sufficient);
  const k = sufficient.length;
  const coverage = coverageQ32(k, total);
  const required = ceilKappaTimesN(ctx.lens.kappaMinQ32, total);
  const boardDigests = Object.freeze(ctx.boardDecisions.map((d) => digestBoardDecision(d)));

  if (k < required || total === 0) {
    return Object.freeze({
      kind: 'INSUFFICIENT_EVIDENCE',
      policyDomainId: domainId,
      subjectId,
      coverageQ32: coverage,
      interval: null,
      lensVersion: ctx.lens.lensVersion,
      methodDigest: ctx.lens.methodDigest,
      graphSnapshotDigest: snapshot.digest,
      seed: ctx.seed,
      boardDecisionDigests: boardDigests,
      stability: 'STABLE',
    });
  }

  const interval = bootstrapInterval(ctx, sufficient);
  const stability = seedStability(ctx, sufficient);

  return Object.freeze({
    kind: 'MEASURED',
    policyDomainId: domainId,
    subjectId,
    coverageQ32: coverage,
    interval,
    lensVersion: ctx.lens.lensVersion,
    methodDigest: ctx.lens.methodDigest,
    graphSnapshotDigest: snapshot.digest,
    seed: ctx.seed,
    boardDecisionDigests: boardDigests,
    stability,
  });
}

export function computeMeasureResult(ctx: MeasureComputationContext): MeasureResult {
  const domains = new Map<string, { domainId: PolicyDomainId; subjectId: string }>();
  for (const binding of ctx.domainBindings) {
    domains.set(`${binding.policyDomainId}|${binding.subjectId}`, {
      domainId: binding.policyDomainId,
      subjectId: binding.subjectId,
    });
  }
  const figures = [...domains.values()].map((row) =>
    computeDomainFigure(ctx, row.domainId, row.subjectId),
  );
  const draft: MeasureResult = Object.freeze({
    asOf: ctx.asOf,
    lensId: ctx.lens.lensId,
    lensVersion: ctx.lens.lensVersion,
    figures: Object.freeze(figures),
    resultDigest: '',
  });
  return Object.freeze({
    ...draft,
    resultDigest: digestMeasureResult(draft),
  });
}