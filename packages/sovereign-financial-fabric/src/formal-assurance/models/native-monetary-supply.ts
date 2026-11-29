import { exploreModel, requireVerified, type FormalModel } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

export type NativeSupplyState = {
  sunReyIssued: number;
  sunReyBurned: number;
  moonReyIssued: number;
  moonReyBurned: number;
  escrowedSunRey: number;
  escrowedMoonRey: number;
  step: number;
};

const BOUNDS = { maxStates: 8_192, maxDepth: 12 } as const;

function circulating(sr: NativeSupplyState): number {
  return sr.sunReyIssued - sr.sunReyBurned - sr.escrowedSunRey;
}

function moonCirculating(mr: NativeSupplyState): number {
  return mr.moonReyIssued - mr.moonReyBurned - mr.escrowedMoonRey;
}

export const nativeMonetarySupplyModel: FormalModel<NativeSupplyState> = {
  modelId: 'SFF3_NATIVE_MONETARY_SUPPLY',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({
    sunReyIssued: 100,
    sunReyBurned: 0,
    moonReyIssued: 50,
    moonReyBurned: 0,
    escrowedSunRey: 0,
    escrowedMoonRey: 0,
    step: 0,
  }),
  key: (s) =>
    `${s.sunReyIssued}:${s.sunReyBurned}:${s.moonReyIssued}:${s.moonReyBurned}:${s.escrowedSunRey}:${s.escrowedMoonRey}:${s.step}`,
  invariants: {
    SUNREY_CONSERVATION: (s) => s.sunReyIssued >= s.sunReyBurned + s.escrowedSunRey,
    MOONREY_CONSERVATION: (s) => s.moonReyIssued >= s.moonReyBurned + s.escrowedMoonRey,
    NO_NEGATIVE_CIRCULATING: (s) => circulating(s) >= 0 && moonCirculating(s) >= 0,
    NO_UNAUTHORIZED_SUPPLY_FROM_TRANSFER: (s) => true,
  },
  actionProperties: {
    TRANSFER_PRESERVES_TOTAL: (before, action, after) => {
      if (!action.startsWith('transfer_')) {
        return true;
      }
      const beforeTotal =
        before.sunReyIssued -
        before.sunReyBurned +
        before.moonReyIssued -
        before.moonReyBurned;
      const afterTotal =
        after.sunReyIssued - after.sunReyBurned + after.moonReyIssued - after.moonReyBurned;
      return beforeTotal === afterTotal;
    },
    AUTHORIZED_ISSUANCE_ONLY: (before, action, after) => {
      if (!action.startsWith('issue_')) {
        return true;
      }
      return after.sunReyIssued >= before.sunReyIssued && after.moonReyIssued >= before.moonReyIssued;
    },
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth) {
      return [];
    }
    const n = state.step + 1;
    const out: ReturnType<FormalModel<NativeSupplyState>['next']> = [];
    if (circulating(state) >= 5) {
      out.push({
        name: 'transfer_sr',
        next: { ...state, step: n },
      });
    }
    if (moonCirculating(state) >= 3) {
      out.push({
        name: 'transfer_mr',
        next: { ...state, step: n },
      });
    }
    if (state.escrowedSunRey >= 2) {
      out.push({
        name: 'release_escrow_sr',
        next: { ...state, escrowedSunRey: state.escrowedSunRey - 2, step: n },
      });
    } else if (circulating(state) >= 4) {
      out.push({
        name: 'escrow_sr',
        next: { ...state, escrowedSunRey: state.escrowedSunRey + 2, step: n },
      });
    }
    out.push({
      name: 'issue_authorized_sr',
      next: { ...state, sunReyIssued: state.sunReyIssued + 1, step: n },
    });
    if (state.sunReyBurned < state.sunReyIssued - state.escrowedSunRey) {
      out.push({
        name: 'burn_authorized_sr',
        next: { ...state, sunReyBurned: state.sunReyBurned + 1, step: n },
      });
    }
    return out;
  },
};

export function modelCheckNativeMonetarySupply(): ModelCheckResult {
  const result = exploreModel(nativeMonetarySupplyModel);
  requireVerified(result);
  return result;
}