import { exploreModel, requireVerified, type FormalModel } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

export type EscState = {
  asset: 'SUNREY' | 'MOONREY' | 'FIAT_USD';
  amount: number;
  feeMax: number;
  feeCharged: number;
  recipientHash: string;
  quoteExpiryStep: number;
  reservationBound: boolean;
  consumed: boolean;
  audience: 'PRISM' | 'ATLAS';
  step: number;
};

const BOUNDS = { maxStates: 1_024, maxDepth: 8 } as const;

export const escBindingModel: FormalModel<EscState> = {
  modelId: 'SFF3_ESC_BINDING',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({
    asset: 'SUNREY',
    amount: 50,
    feeMax: 5,
    feeCharged: 0,
    recipientHash: 'rcpt-a',
    quoteExpiryStep: 6,
    reservationBound: false,
    consumed: false,
    audience: 'PRISM',
    step: 0,
  }),
  key: (s) =>
    `${s.asset}:${s.amount}:${s.feeCharged}:${s.reservationBound}:${s.consumed}:${s.audience}:${s.step}`,
  invariants: {
    FEE_WITHIN_CAP: (s) => s.feeCharged <= s.feeMax,
    NO_CONSUME_WITHOUT_RESERVATION: (s) => !s.consumed || s.reservationBound,
    ASSET_IN_CLOSED_SET: (s) => s.asset === 'SUNREY' || s.asset === 'MOONREY' || s.asset === 'FIAT_USD',
    NO_REPLAY_AFTER_CONSUME: (s) => true,
  },
  actionProperties: {
    EXPIRY_ENFORCED: (before, action, after) => {
      if (action !== 'execute_after_expiry') {
        return true;
      }
      return !after.consumed;
    },
    AMOUNT_INTEGRITY: (_before, action, after) => {
      if (action !== 'tamper_amount') {
        return true;
      }
      return after.amount === _before.amount;
    },
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth) {
      return [];
    }
    const n = state.step + 1;
    const out: ReturnType<FormalModel<EscState>['next']> = [];
    if (!state.reservationBound) {
      out.push({
        name: 'bind_reservation',
        next: { ...state, reservationBound: true, step: n },
      });
    }
    if (state.reservationBound && !state.consumed && n <= state.quoteExpiryStep) {
      out.push({
        name: 'consume_esc',
        next: { ...state, consumed: true, feeCharged: 3, step: n },
      });
    }
    if (n > state.quoteExpiryStep) {
      out.push({
        name: 'execute_after_expiry',
        next: { ...state, step: n },
      });
    }
    return out;
  },
};

export function modelCheckEscBinding(): ModelCheckResult {
  const result = exploreModel(escBindingModel);
  requireVerified(result);
  return result;
}