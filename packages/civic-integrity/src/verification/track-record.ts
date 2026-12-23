import { ONE, q, qclamp01, qdiv, qmul, qsqrt } from './fixed.ts';
import type { BallotRating } from './types.ts';

export type TrackRecordState = {
  goldTasks: number;
  goldCorrect: number;
  brierSumQ32: bigint;
  epochsActive: number;
};

export function createTrackRecordState(): TrackRecordState {
  return { goldTasks: 0, goldCorrect: 0, brierSumQ32: 0n, epochsActive: 0 };
}

/** Stake / influence is track-record weight only — never a coin balance (I1). */
export function trackRecordInfluenceQ32(state: TrackRecordState): bigint {
  if (state.goldTasks === 0) {
    return qdiv(ONE, 2n);
  }
  const meanBrier = qdiv(state.brierSumQ32, BigInt(state.goldTasks));
  const penalty = qsqrt(meanBrier);
  const weight = ONE - penalty;
  return qclamp01(weight);
}

export function goldAccuracyQ32(state: TrackRecordState): bigint {
  if (state.goldTasks === 0) {
    return 0n;
  }
  return q(BigInt(state.goldCorrect), BigInt(state.goldTasks));
}

export function recordGoldOutcome(state: TrackRecordState, voteQ32: BallotRating, truthQ32: BallotRating): TrackRecordState {
  const error = voteQ32 - truthQ32;
  const sq = qmul(error, error);
  const correct = voteQ32 === truthQ32;
  return {
    goldTasks: state.goldTasks + 1,
    goldCorrect: state.goldCorrect + (correct ? 1 : 0),
    brierSumQ32: state.brierSumQ32 + sq,
    epochsActive: state.epochsActive,
  };
}

export function bumpEpoch(state: TrackRecordState): TrackRecordState {
  return { ...state, epochsActive: state.epochsActive + 1 };
}

export function inTrustedCore(
  state: TrackRecordState,
  coreMinEpochs: number,
  coreEntryGoldAccuracy: bigint,
): boolean {
  return state.epochsActive >= coreMinEpochs && goldAccuracyQ32(state) >= coreEntryGoldAccuracy;
}