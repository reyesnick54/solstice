import { ALLOWED_TRANSITIONS, isAllowedTransition } from '../../status/transitions.ts';
import { CLAIM_STATUSES, type ClaimStatus } from '../../status/status.ts';
import { exploreModel, requireVerified, type FormalModel, type Transition } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

export type ClaimStatusState = {
  readonly status: ClaimStatus;
  readonly step: number;
};

const BOUNDS = { maxStates: 4_096, maxDepth: 10 } as const;

export const claimStatusMachineModel: FormalModel<ClaimStatusState> = {
  modelId: 'CIP_CLAIM_STATUS_MACHINE',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({ status: 'PROPOSED', step: 0 }),
  key: (s) => `${s.status}:${s.step}`,
  invariants: {
    LEGAL_STATUS: (s) => (CLAIM_STATUSES as readonly string[]).includes(s.status),
    SUPERSEDED_TERMINAL: (s) => s.status !== 'SUPERSEDED' || ALLOWED_TRANSITIONS.SUPERSEDED.length === 0,
    I7_REPLY_REACHABLE: (s) =>
      s.status !== 'CORROBORATED' || ALLOWED_TRANSITIONS.CORROBORATED.includes('CHALLENGED'),
  },
  actionProperties: {
    ONLY_ALLOWED_EDGES: (before, action, after) => {
      if (!action.startsWith('to_')) {
        return true;
      }
      return isAllowedTransition(before.status, after.status);
    },
    REPLY_PATH_EXISTS: (before, action, after) => {
      if (action !== 'to_CHALLENGED') {
        return true;
      }
      return isAllowedTransition(before.status, 'CHALLENGED');
    },
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth || state.status === 'SUPERSEDED') {
      return [];
    }
    const n = state.step + 1;
    const out: Transition<ClaimStatusState>[] = [];
    for (const to of ALLOWED_TRANSITIONS[state.status]) {
      out.push({
        name: `to_${to}`,
        next: { status: to, step: n },
      });
    }
    return out;
  },
};

export function modelCheckClaimStatusMachine(): ModelCheckResult {
  const result = exploreModel(claimStatusMachineModel);
  requireVerified(result);
  return result;
}