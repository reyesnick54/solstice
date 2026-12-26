import { transitionRequiresGateDecision } from '../../status/transitions.ts';
import type { ClaimStatus } from '../../status/status.ts';
import { exploreModel, requireVerified, type FormalModel, type Transition } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

export type GateIsolationState = {
  readonly status: ClaimStatus;
  readonly step: number;
  readonly gateSeal: boolean;
};

const BOUNDS = { maxStates: 2_048, maxDepth: 8 } as const;

export const gateIsolationModel: FormalModel<GateIsolationState> = {
  modelId: 'CIP_GATE_ISOLATION',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({ status: 'PROPOSED', step: 0, gateSeal: false }),
  key: (s) => `${s.status}:${s.gateSeal}:${s.step}`,
  invariants: {
    FINAL_OUTCOMES_GATE_SEALED: (s) => {
      if (s.status !== 'CORROBORATED' && s.status !== 'DISPUTED') {
        return true;
      }
      return s.gateSeal;
    },
    POBV_STATES_AWAIT_GATE: (s) =>
      !transitionRequiresGateDecision(s.status) || s.status === 'UNDER_VERIFICATION' || s.status === 'CHALLENGED',
  },
  actionProperties: {
    PROPOSAL_NEVER_FINALIZES: (_before, action, after) => {
      if (!action.startsWith('proposal_')) {
        return true;
      }
      return after.status !== 'CORROBORATED' && after.status !== 'DISPUTED';
    },
    GATE_ONLY_CORROBORATES: (before, action, after) => {
      if (!action.startsWith('gate_')) {
        return true;
      }
      if (after.status === 'CORROBORATED') {
        return before.status === 'UNDER_VERIFICATION' || before.status === 'CHALLENGED';
      }
      return true;
    },
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth) {
      return [];
    }
    const n = state.step + 1;
    const out: Transition<GateIsolationState>[] = [];
    if (state.status === 'PROPOSED') {
      out.push({
        name: 'proposal_submit',
        next: { status: 'UNDER_VERIFICATION', step: n, gateSeal: false },
      });
    }
    if (state.status === 'UNDER_VERIFICATION') {
      out.push({
        name: 'gate_corroborate',
        next: { status: 'CORROBORATED', step: n, gateSeal: true },
      });
    }
    if (state.status === 'CORROBORATED') {
      out.push({
        name: 'gate_reply_challenge',
        next: { status: 'CHALLENGED', step: n, gateSeal: true },
      });
    }
    if (state.status === 'CHALLENGED') {
      out.push({
        name: 'gate_reopen_corroborate',
        next: { status: 'CORROBORATED', step: n, gateSeal: true },
      });
    }
    return out;
  },
};

export function modelCheckGateIsolation(): ModelCheckResult {
  const result = exploreModel(gateIsolationModel);
  requireVerified(result);
  return result;
}