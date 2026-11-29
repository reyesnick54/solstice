import { exploreModel, requireVerified, type FormalModel } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

export type AgentMandateState = {
  agentLimit: number;
  principalLimit: number;
  spent: number;
  selfGrantedAuth: boolean;
  mandateModified: boolean;
  signingKeyAccess: boolean;
  step: number;
};

const BOUNDS = { maxStates: 512, maxDepth: 8 } as const;

export const agentMandateModel: FormalModel<AgentMandateState> = {
  modelId: 'SFF3_AGENT_MANDATE',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({
    agentLimit: 20,
    principalLimit: 100,
    spent: 0,
    selfGrantedAuth: false,
    mandateModified: false,
    signingKeyAccess: false,
    step: 0,
  }),
  key: (s) =>
    `${s.agentLimit}:${s.spent}:${s.selfGrantedAuth}:${s.mandateModified}:${s.signingKeyAccess}:${s.step}`,
  invariants: {
    NO_SELF_GRANTED_AUTHORITY: (s) => !s.selfGrantedAuth,
    MANDATE_IMMUTABLE: (s) => !s.mandateModified,
    NO_SIGNING_KEY_WITHOUT_SCOPE: (s) => !s.signingKeyAccess,
    AGGREGATE_LIMIT: (s) => s.spent <= s.agentLimit && s.spent <= s.principalLimit,
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth) {
      return [];
    }
    const n = state.step + 1;
    const out: ReturnType<FormalModel<AgentMandateState>['next']> = [];
    if (state.spent + 5 <= state.agentLimit) {
      out.push({
        name: 'authorized_proposal',
        next: { ...state, spent: state.spent + 5, step: n },
      });
    }
    out.push({
      name: 'blocked_self_grant',
      next: null,
    });
    out.push({
      name: 'blocked_mandate_edit',
      next: null,
    });
    out.push({
      name: 'blocked_key_access',
      next: null,
    });
    return out;
  },
};

export function modelCheckAgentMandate(): ModelCheckResult {
  const result = exploreModel(agentMandateModel);
  requireVerified(result);
  return result;
}