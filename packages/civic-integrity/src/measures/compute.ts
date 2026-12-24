import { encodeString } from '@solstice/sunrey-chain/blocks';

import { asKnown } from '../graph/query.ts';
import type { CegCommitmentNode } from '../graph/nodes.ts';
import { predicateSemanticsForCommitment } from '../graph/predicates/catalog-v2.ts';
import { compareUtcInstant } from '../graph/time.ts';
import { DetRng, ONE } from '../verification/fixed.ts';
import { digestBoardDecision } from './board-decisions.ts';
import type { MeasureComputationContext } from './context.ts';
import {
  aggregateDomainDraws,
  c2gSeed,
  computeCommitmentGap,
  pointGapQ32,
  type C2gCommitmentInput,
  type C2gParameters,
} from './c2g.ts';
import { digestMeasureResult } from './digest.ts';
import { digestLensSpec } from './lens.ts';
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
  readonly c2gInput: C2gCommitmentInput;
};

function observedPointGapQ32(commitment: CegCommitmentNode, observedMinor: bigint): bigint {
  const { direction, evaluationKind } = predicateSemanticsForCommitment(commitment.predicate);
  if (evaluationKind === 'OCCURRENCE') {
    return observedMinor >= 1n ? 0n : ONE;
  }
  // FLOOR keeps the original shortfall formula bit for bit; CEILING inverts (P8.4).
  return direction === 'FLOOR'
    ? commitmentGapQ32(commitment.targetValueMinor, observedMinor)
    : pointGapQ32(direction, commitment.targetValueMinor, observedMinor);
}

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
    // Only due commitments are measured (P8.2 / P8.5); not-yet-due commitments are never in C.
    if (compareUtcInstant(commitment.deadline, ctx.asOf) > 0) {
      continue;
    }
    const { direction, evaluationKind } = predicateSemanticsForCommitment(commitment.predicate);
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
            obs.map((row) => observedPointGapQ32(commitment, row.observedValueMinor)),
            obs.map((row) => parseWeightQ32(ctx.weightsDecision.weightsByClaimId, row.claim.claimId as string)),
          )
        : ONE;
    const sufficient = sufficientWeight(totalW, ctx.lens.wMinQ32);
    const c2gInput: C2gCommitmentInput = Object.freeze({
      commitmentNodeId: binding.commitmentNodeId,
      direction,
      kind: evaluationKind,
      tau: commitment.targetValueMinor,
      due: true,
      observations: Object.freeze(
        obs
          .map((row) => ({
            weightQ32: parseWeightQ32(ctx.weightsDecision.weightsByClaimId, row.claim.claimId as string),
            ...(evaluationKind === 'OCCURRENCE'
              ? { s: (row.observedValueMinor >= 1n ? 1 : 0) as 0 | 1 }
              : { valueMinor: row.observedValueMinor }),
          }))
          .filter((row) => row.weightQ32 > 0n)
          .map((row) => Object.freeze(row)),
      ),
    });
    samples.push(
      Object.freeze({
        commitmentNodeId: binding.commitmentNodeId,
        gapQ32: sufficient ? gapQ32 : ONE,
        weightQ32: totalW,
        sufficient,
        c2gInput,
      }),
    );
  }
  return Object.freeze(samples);
}

function c2gParameters(ctx: MeasureComputationContext): C2gParameters {
  return Object.freeze({
    estimator: ctx.lens.estimator,
    wMinQ32: ctx.lens.wMinQ32,
    bayes: Object.freeze({
      alpha0Q32: ctx.lens.bayesAlpha0Q32,
      beta0Q32: ctx.lens.bayesBeta0Q32,
      s0Q32: ctx.lens.bayesS0Q32,
      drawCount: ctx.lens.bayesDrawCount,
    }),
    bootstrap: Object.freeze({ bootstrapB: ctx.lens.bootstrapDraws }),
  });
}

/** BAYES_C2G_V1 domain draws: per-commitment posterior draws, aggregated draw by draw (EQUAL ω). */
function bayesDomainDraws(
  ctx: MeasureComputationContext,
  domainId: PolicyDomainId,
  subjectId: string,
  graphSnapshotDigest: string,
  sufficientSamples: readonly CommitmentSample[],
  seedSuffix: string,
): bigint[] {
  const params = c2gParameters(ctx);
  const lensDigest = digestLensSpec(ctx.lens);
  const perCommitment = sufficientSamples.map((row) => {
    const seed = c2gSeed({
      subjectNodeId: subjectId,
      domainId,
      commitmentNodeId: row.commitmentNodeId,
      lensVersionDigest: `${lensDigest}:${ctx.seed}${seedSuffix}`,
      asOf: ctx.asOf,
      graphSnapshotDigest,
    });
    const computed = computeCommitmentGap(row.c2gInput, params, seed);
    if (!computed.draws) {
      throw new Error(`commitment ${row.commitmentNodeId} produced no draws`);
    }
    return Object.freeze({ draws: computed.draws, omegaQ32: ONE });
  });
  return aggregateDomainDraws(perCommitment).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function intervalFromSorted(draws: readonly bigint[]): GapIntervalQ32 {
  return Object.freeze({
    p05Q32: percentileFromSorted(draws, 5),
    p50Q32: percentileFromSorted(draws, 50),
    p95Q32: percentileFromSorted(draws, 95),
  });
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

  let interval: GapIntervalQ32;
  let stability: 'STABLE' | 'UNSTABLE';
  if (ctx.lens.estimator === 'BAYES_C2G_V1') {
    interval = intervalFromSorted(bayesDomainDraws(ctx, domainId, subjectId, snapshot.digest, sufficient, ''));
    const p50s: bigint[] = [];
    for (let k = 0; k < ctx.lens.seedStabilityK; k++) {
      p50s.push(
        percentileFromSorted(bayesDomainDraws(ctx, domainId, subjectId, snapshot.digest, sufficient, `:${k}`), 50),
      );
    }
    const min = p50s.reduce((a, b) => (a < b ? a : b), interval.p50Q32);
    const max = p50s.reduce((a, b) => (a > b ? a : b), interval.p50Q32);
    stability = max - min > ctx.lens.seedSpreadToleranceQ32 ? 'UNSTABLE' : 'STABLE';
  } else {
    interval = bootstrapInterval(ctx, sufficient);
    stability = seedStability(ctx, sufficient);
  }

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