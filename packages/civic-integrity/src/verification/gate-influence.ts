import { ONE, q, qmul } from './fixed.ts';
import type { SkyreyVerificationParameterSetV1 } from './params.ts';

export type VerifierTrackRecord = Readonly<{
  readonly epochPseudonym: string;
  readonly resolvedBallots: bigint;
  readonly brierSumQ32: bigint;
  readonly trustedCoreEligible: boolean;
}>;

/** Raw influence from track record (not a coin balance). */
export function stakeFromTrackRecord(record: VerifierTrackRecord): bigint {
  if (record.resolvedBallots <= 0n) {
    return q(1n, 10n);
  }
  const meanBrier = record.brierSumQ32 / record.resolvedBallots;
  const skill = ONE - meanBrier;
  if (skill <= 0n) {
    return q(1n, 100n);
  }
  const growth = qmul(skill, ONE + qmul(q(1n, 10n), record.resolvedBallots));
  return growth > ONE ? ONE : growth;
}

/** Global cap on per-ballot influence (P6.7). */
export const S_EFF_CAP_Q32 = q(15n, 100n);

export function cappedInfluence(stakeQ32: bigint): bigint {
  return stakeQ32 > S_EFF_CAP_Q32 ? S_EFF_CAP_Q32 : stakeQ32;
}

export type BallotInfluenceInput = Readonly<{
  readonly epochPseudonym: string;
  readonly stakeQ32: bigint;
  readonly surpriseQ32: bigint;
}>;

/**
 * Correlated-surprise collusion cap for gate ballots (fixture-friendly simplification).
 */
export function applyGateCollusionCap(
  params: SkyreyVerificationParameterSetV1,
  ballots: readonly BallotInfluenceInput[],
): readonly bigint[] {
  return ballots.map((row) => {
    const absSurprise = row.surpriseQ32 < 0n ? -row.surpriseQ32 : row.surpriseQ32;
    const penalty = qmul(params.iotaQ32, absSurprise);
    let scaled = qmul(row.stakeQ32, penalty >= ONE ? 0n : ONE - penalty);
    const floor = qmul(params.gammaQ32, row.stakeQ32);
    if (scaled < floor) {
      scaled = floor;
    }
    return scaled;
  });
}