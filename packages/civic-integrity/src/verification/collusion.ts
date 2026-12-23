import { civicRecordDigest } from '../codec/hash.ts';
import { ONE, qmul, isqrt } from './fixed.ts';
import type { SkyreyPobvParameters } from './params.ts';
import type { CoordinationFlagRecordV1, EpochPseudonym, RevealedBallotV1 } from './types.ts';

export type SurpriseVectorV1 = Readonly<{
  readonly epochPseudonym: EpochPseudonym;
  readonly surprises: readonly bigint[];
}>;

export function correlatedSurpriseScore(a: readonly bigint[], b: readonly bigint[]): bigint {
  const length = a.length < b.length ? a.length : b.length;
  if (length === 0) {
    return 0n;
  }
  let dot = 0n;
  let normA = 0n;
  let normB = 0n;
  for (let index = 0; index < length; index += 1) {
    dot += a[index]! * b[index]!;
    normA += a[index]! * a[index]!;
    normB += b[index]! * b[index]!;
  }
  if (normA === 0n || normB === 0n) {
    return 0n;
  }
  const denom = isqrt(normA) * isqrt(normB);
  if (denom === 0n) {
    return 0n;
  }
  const raw = (dot * ONE) / denom;
  return raw > ONE ? ONE : raw;
}

export function detectCoordinationFlags(input: {
  readonly epochId: string;
  readonly vectors: readonly SurpriseVectorV1[];
  readonly params: SkyreyPobvParameters;
}): CoordinationFlagRecordV1 {
  const flagged = new Set<EpochPseudonym>();
  const sorted = [...input.vectors].sort((a, b) =>
    (a.epochPseudonym as string) < (b.epochPseudonym as string) ? -1 : 1,
  );
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      if (sorted[i]!.surprises.length < 2 || sorted[j]!.surprises.length < 2) {
        continue;
      }
      const left = sorted[i]!.surprises;
      const right = sorted[j]!.surprises;
      if (left.length !== right.length) {
        continue;
      }
      let identical = true;
      for (let k = 0; k < left.length; k += 1) {
        if (left[k] !== right[k]) {
          identical = false;
          break;
        }
      }
      const score = identical ? ONE : correlatedSurpriseScore(left, right);
      if (score === ONE) {
        flagged.add(sorted[i]!.epochPseudonym);
        flagged.add(sorted[j]!.epochPseudonym);
      }
    }
  }
  const flaggedList = [...flagged].sort((a, b) => ((a as string) < (b as string) ? -1 : 1));
  const clusterBody = Object.freeze({
    schemaVersion: 'cip.collusion_cluster.v1',
    epochId: input.epochId,
    flaggedPseudonyms: flaggedList.map((p) => p as string),
  });
  return Object.freeze({
    schemaVersion: 'cip.coordination_flag.v1',
    epochId: input.epochId,
    flaggedPseudonyms: Object.freeze(flaggedList),
    clusterDigest: civicRecordDigest('sunrey/civic/collusion_cluster/v1', clusterBody),
  });
}

export function effectiveInfluenceWeights(
  baseWeights: ReadonlyMap<EpochPseudonym, bigint>,
  flagged: ReadonlySet<EpochPseudonym>,
  params: SkyreyPobvParameters,
): ReadonlyMap<EpochPseudonym, bigint> {
  const out = new Map<EpochPseudonym, bigint>();
  const retain = ONE - params.gamma;
  for (const [pseudonym, weight] of baseWeights.entries()) {
    const scaled = flagged.has(pseudonym) ? qmul(weight, retain) : weight;
    out.set(pseudonym, scaled);
  }
  return out;
}

export function coordinationFlagSet(record: CoordinationFlagRecordV1): ReadonlySet<EpochPseudonym> {
  return new Set(record.flaggedPseudonyms);
}

/** Deterministic surprise residual vs epoch mean rating (Q32.32). */
export function ballotSurprise(ballots: readonly RevealedBallotV1[], ballot: RevealedBallotV1): bigint {
  if (ballots.length === 0) {
    return ballot.ratingQ32;
  }
  let sum = 0n;
  for (const row of ballots) {
    sum += row.ratingQ32;
  }
  const mean = sum / BigInt(ballots.length);
  return ballot.ratingQ32 - mean;
}