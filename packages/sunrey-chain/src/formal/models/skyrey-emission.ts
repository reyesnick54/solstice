import { computeEmissionMinor } from '../../skyrey/emission/emission-computation.ts';
import { wiseSplit } from '../../native-assets/wise.ts';
import type { FormalModel, Transition } from '../explore.ts';
import type { FormalModelBounds } from '../types.ts';

export type SkyReyEmissionState = {
  readonly epoch: number;
  readonly workMinor: bigint;
  readonly settled: boolean;
  readonly emittedEpochs: readonly number[];
  readonly emittedTotal: bigint;
  readonly scheduleTotal: bigint;
  readonly capMinor: bigint;
  readonly phiPpm: bigint;
  readonly lastSplitSum: bigint;
  readonly lastEmissionMinor: bigint;
  readonly steps: number;
};

export function createSkyReyEmissionModel(bounds: FormalModelBounds, allowDoubleEmit = false): FormalModel<SkyReyEmissionState> {
  const maxEpoch = Math.max(bounds.maxEpochs ?? 2, 1);
  const capMinor = BigInt(bounds.maxQuantity ?? 5);
  const phiPpm = 500_000n;
  const scheduleTotal = capMinor * BigInt(maxEpoch + 1);
  return {
    modelId: 'SKYREY_EMISSION',
    modelVersion: '1.0.0',
    bounds: { maxEpochs: maxEpoch, maxQuantity: Number(capMinor) },
    init: () => ({
      epoch: 0,
      workMinor: 0n,
      settled: false,
      emittedEpochs: [],
      emittedTotal: 0n,
      scheduleTotal,
      capMinor,
      phiPpm,
      lastSplitSum: 0n,
      lastEmissionMinor: 0n,
      steps: 0,
    }),
    next: (state) => {
      const out: Transition<SkyReyEmissionState>[] = [];
      if (state.steps >= maxEpoch * 3) {
        return out;
      }
      if (!state.settled && state.epoch < maxEpoch) {
        for (const work of [2n] as const) {
          out.push({
            name: `SettleWork(${work})`,
            next: { ...state, workMinor: work, settled: true, steps: state.steps + 1 },
          });
        }
      }
      if (state.settled) {
        const emissionMinor = computeEmissionMinor({
          workUnitsMinor: state.workMinor,
          capMinor: state.capMinor,
          phiPpm: state.phiPpm,
        });
        const shares =
          emissionMinor > 0n
            ? wiseSplit([{ epochPseudonym: 'verifier-a', deltaRMinor: state.workMinor }], emissionMinor)
            : [];
        const splitSum = shares.reduce((acc, row) => acc + row.quantity, 0n);
        const targetEpoch = state.epoch;
        const duplicateAllowed =
          allowDoubleEmit && state.emittedEpochs.includes(targetEpoch) && state.emittedEpochs.length < maxEpoch + 1;
        if (
          emissionMinor > 0n &&
          (!state.emittedEpochs.includes(targetEpoch) || duplicateAllowed)
        ) {
          out.push({
            name: `EmitEpoch(${targetEpoch})`,
            next: {
              ...state,
              epoch: state.epoch + 1,
              settled: false,
              workMinor: 0n,
              emittedEpochs: [...state.emittedEpochs, targetEpoch],
              emittedTotal: state.emittedTotal + emissionMinor,
              lastSplitSum: splitSum,
              lastEmissionMinor: emissionMinor,
              steps: state.steps + 1,
            },
          });
        }
      }
      return out;
    },
    key: (state) =>
      `${state.epoch}|${state.settled}|${state.workMinor}|${state.emittedEpochs.join(',')}|${state.emittedTotal}`,
    invariants: {
      CAP_RESPECTED: (state) => {
        if (!state.settled) {
          return true;
        }
        const emissionMinor = computeEmissionMinor({
          workUnitsMinor: state.workMinor,
          capMinor: state.capMinor,
          phiPpm: state.phiPpm,
        });
        return emissionMinor <= state.capMinor;
      },
      SCHEDULE_TOTAL: (state) => state.emittedTotal <= state.scheduleTotal,
      EPOCH_MONOTONIC: (state) => state.epoch >= state.emittedEpochs.length,
      NO_DOUBLE_EMIT: (state) => new Set(state.emittedEpochs).size === state.emittedEpochs.length,
      SPLIT_CONSERVES: (state) => state.lastSplitSum === 0n || state.lastSplitSum === state.lastEmissionMinor,
    },
    actionProperties: {
      EMIT_ONLY_AFTER_SETTLE: (before, action, after) =>
        !action.startsWith('EmitEpoch') || (before.settled && !after.settled),
    },
  };
}

export function createBrokenSkyReyEmissionModel(bounds: FormalModelBounds): FormalModel<SkyReyEmissionState> {
  const base = createSkyReyEmissionModel(bounds, false);
  return {
    ...base,
    next: (state) => {
      const out = [...base.next(state)];
      if (state.emittedEpochs.length > 0 && state.steps < (bounds.maxEpochs ?? 2) * 3) {
        out.push({
          name: 'DuplicateEmit',
          next: {
            ...state,
            emittedEpochs: [...state.emittedEpochs, state.emittedEpochs[0]!],
            emittedTotal: state.emittedTotal + 1n,
            steps: state.steps + 1,
          },
        });
      }
      return out;
    },
  };
}

export function emissionModelArithmeticCheck(input: {
  readonly workUnitsMinor: bigint;
  readonly capMinor: bigint;
  readonly phiPpm: bigint;
}): bigint {
  return computeEmissionMinor(input);
}