import { exploreModel, requireVerified, type FormalModel } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

export type PeiState = {
  signerBound: boolean;
  mandateScopeOk: boolean;
  domainSeparated: boolean;
  economicTermsHash: string;
  consumed: boolean;
  consumptionCount: number;
  financialAuthSeparate: boolean;
  step: number;
};

const BOUNDS = { maxStates: 256, maxDepth: 6 } as const;

export const peiConsumptionModel: FormalModel<PeiState> = {
  modelId: 'SFF3_PEI_CONSUMPTION',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({
    signerBound: false,
    mandateScopeOk: false,
    domainSeparated: true,
    economicTermsHash: 'terms-v1',
    consumed: false,
    consumptionCount: 0,
    financialAuthSeparate: false,
    step: 0,
  }),
  key: (s) =>
    `${s.signerBound}:${s.mandateScopeOk}:${s.consumed}:${s.consumptionCount}:${s.financialAuthSeparate}:${s.step}`,
  invariants: {
    BOUNDED_INSTRUCTION_CONSUMPTION: (s) => s.consumptionCount <= 1,
    DOMAIN_SEPARATION: (s) => s.domainSeparated,
    MANDATE_REQUIRED: (s) => !s.consumed || s.mandateScopeOk,
  },
  actionProperties: {
    COMM_CREDENTIALS_INSUFFICIENT: (before, action, after) => {
      if (action !== 'execute_with_message_only') {
        return true;
      }
      return after.consumed === before.consumed;
    },
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth) {
      return [];
    }
    const n = state.step + 1;
    const out: ReturnType<FormalModel<PeiState>['next']> = [];
    if (!state.signerBound) {
      out.push({ name: 'bind_signer', next: { ...state, signerBound: true, step: n } });
    }
    if (!state.mandateScopeOk) {
      out.push({ name: 'verify_mandate', next: { ...state, mandateScopeOk: true, step: n } });
    }
    if (state.signerBound && state.mandateScopeOk && !state.financialAuthSeparate) {
      out.push({
        name: 'attach_financial_auth',
        next: { ...state, financialAuthSeparate: true, step: n },
      });
    }
    if (
      state.signerBound &&
      state.mandateScopeOk &&
      state.financialAuthSeparate &&
      state.consumptionCount === 0
    ) {
      out.push({
        name: 'consume_pei',
        next: { ...state, consumed: true, consumptionCount: 1, step: n },
      });
    }
    out.push({
      name: 'execute_with_message_only',
      next: { ...state, step: n },
    });
    return out;
  },
};

export function modelCheckPeiConsumption(): ModelCheckResult {
  const result = exploreModel(peiConsumptionModel);
  requireVerified(result);
  return result;
}