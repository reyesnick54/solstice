import { exploreModel, requireVerified, type FormalModel, type Transition } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

/** Abstract WISE emission cell — measure digests are decoys only (I1). */
export type ScoreBlindState = {
  readonly gateOutcomeDigest: string;
  readonly measureDigest: string;
  readonly emissionUnits: bigint;
  readonly step: number;
};

const BOUNDS = { maxStates: 512, maxDepth: 6 } as const;

function emissionFromGate(gateOutcomeDigest: string): bigint {
  let acc = 0n;
  for (let i = 0; i < gateOutcomeDigest.length; i += 1) {
    acc += BigInt(gateOutcomeDigest.charCodeAt(i));
  }
  return (acc % 1_000n) + 1n;
}

export const scoreBlindWiseModel: FormalModel<ScoreBlindState> = {
  modelId: 'CIP_SCORE_BLIND_WISE',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({
    gateOutcomeDigest: 'gate-fixed',
    measureDigest: 'm0',
    emissionUnits: emissionFromGate('gate-fixed'),
    step: 0,
  }),
  key: (s) => `${s.gateOutcomeDigest}:${s.measureDigest}:${s.emissionUnits}:${s.step}`,
  invariants: {
    EMISSION_INDEPENDENT_OF_MEASURE: (s) => s.emissionUnits === emissionFromGate(s.gateOutcomeDigest),
    POSITIVE_INTEGER_EMISSION: (s) => s.emissionUnits > 0n,
  },
  actionProperties: {
    MEASURE_SWAP_IS_INVARIANT: (before, action, after) => {
      if (!action.startsWith('swap_measure_')) {
        return true;
      }
      return after.emissionUnits === before.emissionUnits;
    },
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth) {
      return [];
    }
    const n = state.step + 1;
    const out: Transition<ScoreBlindState>[] = [];
    for (const suffix of ['a', 'b', 'c'] as const) {
      out.push({
        name: `swap_measure_${suffix}`,
        next: {
          ...state,
          measureDigest: `m-${suffix}-${n}`,
          step: n,
        },
      });
    }
    if (state.gateOutcomeDigest === 'gate-fixed') {
      out.push({
        name: 'gate_outcome_change',
        next: {
          gateOutcomeDigest: 'gate-alt',
          measureDigest: state.measureDigest,
          emissionUnits: emissionFromGate('gate-alt'),
          step: n,
        },
      });
    }
    return out;
  },
};

export function modelCheckScoreBlindWise(): ModelCheckResult {
  const result = exploreModel(scoreBlindWiseModel);
  requireVerified(result);
  return result;
}