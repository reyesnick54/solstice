import { civicRecordDigest } from '../../codec/hash.ts';
import { ONE, qdiv, qmul } from '../fixed.ts';
import type { SkyreyPobvParameters } from '../params.ts';
import type { BridgingMetricsV1, EpochPseudonym, RevealedBallotV1 } from '../types.ts';
import { baseInfluenceWeight, type VerifierTrackRecordV1 } from '../track-record.ts';
import { effectiveInfluenceWeights } from '../collusion.ts';

export type FoldedBridgingModelV1 = Readonly<{
  readonly schemaVersion: 'cip.folded_bridging_model.v1';
  readonly claimId: string;
  readonly epochId: string;
  readonly parameterSetVersion: string;
  readonly coreInterceptQ32: string;
  readonly viewpointSlopes: readonly { readonly pseudonym: string; readonly slopeQ32: string }[];
}>;

export function foldedBridgingModelDigest(model: FoldedBridgingModelV1): string {
  return civicRecordDigest('sunrey/civic/bridging_model/v1', model);
}

function viewpointSplitWeights(
  ballots: readonly RevealedBallotV1[],
  weights: ReadonlyMap<EpochPseudonym, bigint>,
  supporting: boolean,
): { plus: bigint; minus: bigint } {
  let plus = 0n;
  let minus = 0n;
  for (const ballot of ballots) {
    const isSupporting = ballot.ratingQ32 >= ONE / 2n;
    if (isSupporting !== supporting) {
      continue;
    }
    const w = weights.get(ballot.epochPseudonym) ?? 0n;
    if (ballot.viewpointQ32 >= 0n) {
      plus += w;
    } else {
      minus += w;
    }
  }
  return { plus, minus };
}

function dispersion(plus: bigint, minus: bigint): bigint {
  const sum = plus + minus;
  if (sum === 0n) {
    return 0n;
  }
  const minSide = plus < minus ? plus : minus;
  return qdiv(minSide, sum);
}

export function computeBridgingMetrics(input: {
  readonly ballots: readonly RevealedBallotV1[];
  readonly trackRecords: readonly VerifierTrackRecordV1[];
  readonly trustedCore: ReadonlySet<EpochPseudonym>;
  readonly coordinationFlagged: ReadonlySet<EpochPseudonym>;
  readonly params: SkyreyPobvParameters;
}): BridgingMetricsV1 {
  const base = new Map<EpochPseudonym, bigint>();
  for (const record of input.trackRecords) {
    base.set(record.epochPseudonym, baseInfluenceWeight(record));
  }
  const weights = effectiveInfluenceWeights(base, input.coordinationFlagged, input.params);

  let weightSum = 0n;
  let weightedRating = 0n;
  let coreWeightSum = 0n;
  let coreSignedSum = 0n;
  for (const ballot of input.ballots) {
    const w = weights.get(ballot.epochPseudonym) ?? 0n;
    weightSum += w;
    weightedRating += qmul(w, ballot.ratingQ32);
    if (input.trustedCore.has(ballot.epochPseudonym)) {
      coreWeightSum += w;
      const signed = ballot.ratingQ32 * 2n - ONE;
      coreSignedSum += qmul(w, signed);
    }
  }
  const weightedSupportQ32 = weightSum === 0n ? 0n : qdiv(weightedRating, weightSum);
  const coreInterceptQ32 = coreWeightSum === 0n ? 0n : qdiv(coreSignedSum, coreWeightSum);

  const supporting = viewpointSplitWeights(input.ballots, weights, true);
  const opposing = viewpointSplitWeights(input.ballots, weights, false);

  return Object.freeze({
    coreInterceptQ32,
    weightedSupportQ32,
    supportingDispersionQ32: dispersion(supporting.plus, supporting.minus),
    opposingDispersionQ32: dispersion(opposing.plus, opposing.minus),
    coordinationFlagged: input.coordinationFlagged.size > 0,
  });
}

export function buildFoldedBridgingModel(input: {
  readonly claimId: string;
  readonly epochId: string;
  readonly params: SkyreyPobvParameters;
  readonly metrics: BridgingMetricsV1;
  readonly ballots: readonly RevealedBallotV1[];
}): FoldedBridgingModelV1 {
  const slopes = [...input.ballots]
    .map((b) => ({
      pseudonym: b.epochPseudonym as string,
      slopeQ32: b.viewpointQ32.toString(),
    }))
    .sort((a, b) => (a.pseudonym < b.pseudonym ? -1 : a.pseudonym > b.pseudonym ? 1 : 0));
  return Object.freeze({
    schemaVersion: 'cip.folded_bridging_model.v1',
    claimId: input.claimId,
    epochId: input.epochId,
    parameterSetVersion: input.params.parameterSetVersion,
    coreInterceptQ32: input.metrics.coreInterceptQ32.toString(),
    viewpointSlopes: Object.freeze(slopes),
  });
}