import type { FormalModel, Transition } from '../explore.ts';
import type { FormalModelBounds } from '../types.ts';

export type ScoreBlindnessState = {
  readonly measureA: number;
  readonly measureB: number;
  readonly emission: bigint;
  readonly splitDigest: string;
  readonly voucher: bigint;
  readonly fee: bigint;
  readonly bond: bigint;
  readonly custodyGate: 'ALLOW' | 'DENY';
  readonly poisonMoney: boolean;
  readonly steps: number;
};

export function createScoreBlindnessI1Model(
  bounds: FormalModelBounds,
  poisonMoney = false,
): FormalModel<ScoreBlindnessState> {
  const maxMeasure = Math.max(bounds.maxQuantity ?? 2, 2);
  return {
    modelId: 'SCORE_BLINDNESS_I1',
    modelVersion: '1.0.0',
    bounds: { maxQuantity: maxMeasure },
    init: () => ({
      measureA: 0,
      measureB: 1,
      emission: 0n,
      splitDigest: 'split:0',
      voucher: 0n,
      fee: 0n,
      bond: 0n,
      custodyGate: 'ALLOW',
      poisonMoney: false,
      steps: 0,
    }),
    next: (state) => {
      if (state.steps >= 4) {
        return [];
      }
      const out: Transition<ScoreBlindnessState>[] = [];
      const measureSteps: readonly [number, number][] = [
        [0, 1],
        [2, 0],
        [1, 2],
      ];
      for (const [a, b] of measureSteps) {
        if (a > maxMeasure || b > maxMeasure || a === b) {
          continue;
        }
        out.push({
          name: `VaryMeasures(${a},${b})`,
          next: { ...state, measureA: a, measureB: b, steps: state.steps + 1 },
        });
      }
      if (!poisonMoney) {
        out.push({
          name: 'Emit+1',
          next: {
            ...state,
            emission: state.emission + 1n,
            splitDigest: `split:${state.emission + 1n}`,
            steps: state.steps + 1,
          },
        });
      } else {
        out.push({
          name: 'PoisonEmitFromMeasure',
          next: {
            ...state,
            emission: state.emission + BigInt(state.measureA),
            poisonMoney: true,
            steps: state.steps + 1,
          },
        });
      }
      return out;
    },
    key: (state) =>
      `${state.measureA}|${state.measureB}|${state.emission}|${state.splitDigest}|${state.voucher}|${state.fee}|${state.bond}|${state.custodyGate}`,
    invariants: {
      MONEY_INDEPENDENT_OF_MEASURE_WORLD_A: (state) => !state.poisonMoney,
      MONEY_INDEPENDENT_OF_MEASURE_WORLD_B: (state) => state.measureA !== state.measureB || state.measureA === 0,
    },
    actionProperties: {
      I1_MEASURE_STEP_LEAVES_MONEY: (before, action, after) =>
        !action.startsWith('VaryMeasures') ||
        (before.emission === after.emission &&
          before.splitDigest === after.splitDigest &&
          before.voucher === after.voucher &&
          before.fee === after.fee &&
          before.bond === after.bond &&
          before.custodyGate === after.custodyGate),
    },
  };
}

export function createBrokenScoreBlindnessI1Model(bounds: FormalModelBounds): FormalModel<ScoreBlindnessState> {
  return createScoreBlindnessI1Model(bounds, true);
}