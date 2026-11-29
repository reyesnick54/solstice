import { exploreModel, requireVerified, type FormalModel } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

type ReservationSlot = {
  readonly id: string;
  readonly owner: string;
  readonly amount: number;
  readonly consumed: number;
  readonly status: 'ACTIVE' | 'RELEASED' | 'CONSUMED';
};

export type ReservationState = {
  available: number;
  reservations: readonly ReservationSlot[];
  step: number;
};

const BOUNDS = { maxStates: 4_096, maxDepth: 10 } as const;

function reservedTotal(s: ReservationState): number {
  return s.reservations
    .filter((r) => r.status === 'ACTIVE')
    .reduce((sum, r) => sum + (r.amount - r.consumed), 0);
}

export const financialReservationModel: FormalModel<ReservationState> = {
  modelId: 'SFF3_FINANCIAL_RESERVATION',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({ available: 100, reservations: [], step: 0 }),
  key: (s) => `${s.available}:${reservedTotal(s)}:${s.reservations.length}:${s.step}`,
  invariants: {
    NO_OVER_RESERVATION: (s) => s.available >= 0 && reservedTotal(s) <= 100,
    NO_DOUBLE_CONSUMPTION: (s) =>
      s.reservations.every((r) => r.consumed <= r.amount && r.consumed >= 0),
    UNIQUE_ACTIVE_SLOT_IDS: (s) => {
      const active = s.reservations.filter((r) => r.status === 'ACTIVE');
      const ids = new Set(active.map((r) => r.id));
      return ids.size === active.length;
    },
  },
  actionProperties: {
    ACQUIRE_ATOMIC: (_before, action, after) => {
      if (action !== 'acquire') {
        return true;
      }
      return after.available <= _before.available;
    },
    PARTIAL_CONSUME_BOUNDED: (_before, action, after) => {
      if (!action.startsWith('consume_')) {
        return true;
      }
      return reservedTotal(after) <= reservedTotal(_before);
    },
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth) {
      return [];
    }
    const n = state.step + 1;
    const out: ReturnType<FormalModel<ReservationState>['next']> = [];
    if (state.available >= 10 && state.reservations.filter((r) => r.status === 'ACTIVE').length < 3) {
      out.push({
        name: 'acquire',
        next: {
          available: state.available - 10,
          step: n,
          reservations: [
            ...state.reservations,
            { id: `r${n}`, owner: `p${n}`, amount: 10, consumed: 0, status: 'ACTIVE' },
          ],
        },
      });
    }
    const active = state.reservations.find((r) => r.status === 'ACTIVE' && r.consumed < r.amount);
    if (active) {
      out.push({
        name: 'consume_partial',
        next: {
          ...state,
          step: n,
          reservations: state.reservations.map((r) => {
            if (r.id !== active.id) {
              return r;
            }
            const consumed = Math.min(r.amount, r.consumed + 3);
            return {
              ...r,
              consumed,
              status: consumed >= r.amount ? 'CONSUMED' : 'ACTIVE',
            };
          }),
        },
      });
      out.push({
        name: 'release',
        next: {
          ...state,
          step: n,
          available: state.available + (active.amount - active.consumed),
          reservations: state.reservations.map((r) =>
            r.id === active.id ? { ...r, status: 'RELEASED' } : r,
          ),
        },
      });
    }
    return out;
  },
};

export function modelCheckFinancialReservation(): ModelCheckResult {
  const result = exploreModel(financialReservationModel);
  requireVerified(result);
  return result;
}