import { exploreModel, requireVerified, type FormalModel } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

type SettlementLeg = 'PENDING_AUTH' | 'RESERVED' | 'PROVIDER_ACK' | 'FINAL' | 'FAILED' | 'COMPENSATED';

export type SettlementState = {
  leg: SettlementLeg;
  hasAuthority: boolean;
  dependencySatisfied: boolean;
  providerAcked: boolean;
  finalized: boolean;
  idempotencyKey: string | null;
  replayAttempts: number;
  step: number;
};

const BOUNDS = { maxStates: 512, maxDepth: 8 } as const;

export const settlementOrchestrationModel: FormalModel<SettlementState> = {
  modelId: 'SFF3_SETTLEMENT_ORCHESTRATION',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({
    leg: 'PENDING_AUTH',
    hasAuthority: false,
    dependencySatisfied: false,
    providerAcked: false,
    finalized: false,
    idempotencyKey: null,
    replayAttempts: 0,
    step: 0,
  }),
  key: (s) =>
    `${s.leg}:${s.hasAuthority}:${s.dependencySatisfied}:${s.providerAcked}:${s.finalized}:${s.replayAttempts}:${s.step}`,
  invariants: {
    NO_EXECUTION_WITHOUT_AUTHORITY: (s) => s.leg !== 'RESERVED' && s.leg !== 'FINAL' ? true : s.hasAuthority,
    PROVIDER_ACK_NOT_FINALITY: (s) => !(s.providerAcked && s.finalized && s.leg === 'PROVIDER_ACK'),
    NO_BYPASS_DEPENDENCY: (s) => s.leg !== 'FINAL' || s.dependencySatisfied,
    REPLAY_BOUNDED: (s) => s.replayAttempts <= 2,
  },
  actionProperties: {
    FINANCIAL_EFFECT_ONCE: (_before, action, after) => {
      if (action !== 'replay_settlement') {
        return true;
      }
      return !(after.finalized && _before.finalized);
    },
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth) {
      return [];
    }
    const n = state.step + 1;
    const out: ReturnType<FormalModel<SettlementState>['next']> = [];
    if (state.leg === 'PENDING_AUTH' && !state.hasAuthority) {
      out.push({
        name: 'grant_authority',
        next: { ...state, hasAuthority: true, idempotencyKey: `idem-${n}`, step: n },
      });
    }
    if (state.leg === 'PENDING_AUTH' && state.hasAuthority) {
      out.push({
        name: 'reserve',
        next: { ...state, leg: 'RESERVED', step: n },
      });
    }
    if (state.leg === 'RESERVED') {
      out.push({
        name: 'satisfy_dependency',
        next: { ...state, dependencySatisfied: true, step: n },
      });
      out.push({
        name: 'provider_ack',
        next: { ...state, leg: 'PROVIDER_ACK', providerAcked: true, step: n },
      });
    }
    if (state.leg === 'PROVIDER_ACK' && state.dependencySatisfied && state.hasAuthority) {
      out.push({
        name: 'finalize',
        next: { ...state, leg: 'FINAL', finalized: true, step: n },
      });
    }
    if (state.idempotencyKey && !state.finalized && state.replayAttempts < 2) {
      out.push({
        name: 'replay_settlement',
        next: { ...state, replayAttempts: state.replayAttempts + 1, step: n },
      });
    }
    if (state.leg === 'RESERVED' && !state.hasAuthority) {
      out.push({
        name: 'illegal_reserve',
        next: null,
      });
    }
    return out;
  },
};

export function modelCheckSettlementOrchestration(): ModelCheckResult {
  const result = exploreModel(settlementOrchestrationModel);
  requireVerified(result);
  return result;
}