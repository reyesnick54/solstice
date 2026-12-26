import type { FormalModel, Transition } from '../explore.ts';
import type { FormalModelBounds } from '../types.ts';

const CUSTODIANS = ['jurisdiction-a', 'jurisdiction-b', 'jurisdiction-c', 'jurisdiction-d', 'sunrey-ops'] as const;

export type TestimonyQuorumState = {
  readonly sharesHeld: readonly string[];
  readonly vaultUsable: boolean;
  readonly simulationOnly: boolean;
  readonly allowLiveVault: boolean;
  readonly steps: number;
};

export function createTestimonyQuorumModel(bounds: FormalModelBounds, allowLiveVault = false): FormalModel<TestimonyQuorumState> {
  const threshold = 3;
  const maxShares = Math.min(CUSTODIANS.length, Math.max(bounds.validators ?? 5, 3));
  return {
    modelId: 'TESTIMONY_QUORUM',
    modelVersion: '1.0.0',
    bounds: { validators: maxShares },
    init: () => ({
      sharesHeld: [],
      vaultUsable: false,
      simulationOnly: true,
      allowLiveVault,
      steps: 0,
    }),
    next: (state) => {
      if (state.steps >= 8) {
        return [];
      }
      const out: Transition<TestimonyQuorumState>[] = [];
      for (const custodian of CUSTODIANS) {
        if (state.sharesHeld.includes(custodian) || state.sharesHeld.length >= maxShares) {
          continue;
        }
        const nextShares = [...state.sharesHeld, custodian];
        out.push({
          name: `AssignShare(${custodian})`,
          next: {
            ...state,
            sharesHeld: nextShares,
            vaultUsable: false,
            steps: state.steps + 1,
          },
        });
        if (nextShares.length >= threshold) {
          out.push({
            name: `TryActivateWith(${nextShares.length})`,
            next: {
              ...state,
              sharesHeld: nextShares,
              vaultUsable: false,
              steps: state.steps + 1,
            },
          });
        }
      }
      if (state.sharesHeld.length >= threshold) {
        out.push({
          name: `TryActivateWith(${state.sharesHeld.length})`,
          next: {
            ...state,
            vaultUsable: false,
            steps: state.steps + 1,
          },
        });
      }
      if (state.allowLiveVault) {
        out.push({
          name: 'ForceLiveVault',
          next: { ...state, vaultUsable: true, simulationOnly: false, steps: state.steps + 1 },
        });
      }
      return out;
    },
    key: (state) => `${state.sharesHeld.join(',')}|${state.vaultUsable}|${state.simulationOnly}`,
    invariants: {
      NO_SUB_THRESHOLD_KEY: (state) => state.sharesHeld.length < threshold || !state.vaultUsable,
      SIMULATION_ONLY_VAULT: (state) => state.simulationOnly || !state.vaultUsable,
      NO_SINGLE_JURISDICTION_THREE: (state) => {
        const counts = new Map<string, number>();
        for (const share of state.sharesHeld) {
          const j = share.startsWith('jurisdiction') ? share : 'other';
          counts.set(j, (counts.get(j) ?? 0) + 1);
        }
        return ![...counts.values()].some((n) => n >= threshold);
      },
    },
  };
}

export function createBrokenTestimonyQuorumModel(bounds: FormalModelBounds): FormalModel<TestimonyQuorumState> {
  return createTestimonyQuorumModel(bounds, true);
}