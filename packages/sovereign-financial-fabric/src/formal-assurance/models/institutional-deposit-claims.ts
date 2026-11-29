import { exploreModel, requireVerified, type FormalModel } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

type Claim = {
  readonly claimId: string;
  readonly liabilityRef: string;
  readonly issuerAuthorized: boolean;
  readonly status: 'ISSUED' | 'REDEEMED';
};

export type DepositClaimState = {
  liabilitiesOutstanding: number;
  claims: readonly Claim[];
  srSupply: number;
  mrSupply: number;
  step: number;
};

const BOUNDS = { maxStates: 2_048, maxDepth: 8 } as const;

function issuedClaims(s: DepositClaimState): number {
  return s.claims.filter((c) => c.status === 'ISSUED').length;
}

export const institutionalDepositClaimModel: FormalModel<DepositClaimState> = {
  modelId: 'SFF3_INSTITUTIONAL_DEPOSIT_CLAIM',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({
    liabilitiesOutstanding: 100,
    claims: [],
    srSupply: 1_000,
    mrSupply: 500,
    step: 0,
  }),
  key: (s) =>
    `${s.liabilitiesOutstanding}:${issuedClaims(s)}:${s.srSupply}:${s.mrSupply}:${s.step}`,
  invariants: {
    CLAIMS_LE_LIABILITIES: (s) => issuedClaims(s) <= s.liabilitiesOutstanding,
    NO_DUPLICATE_LIABILITY: (s) => {
      const refs = s.claims.filter((c) => c.status === 'ISSUED').map((c) => c.liabilityRef);
      return new Set(refs).size === refs.length;
    },
    CLAIMS_DO_NOT_MINT_NATIVE: (s) => s.srSupply === 1_000 && s.mrSupply === 500,
    ISSUER_AUTH_REQUIRED: (s) =>
      s.claims.every((c) => c.status !== 'ISSUED' || c.issuerAuthorized),
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth) {
      return [];
    }
    const n = state.step + 1;
    const out: ReturnType<FormalModel<DepositClaimState>['next']> = [];
    const liability = `liab-${n}`;
    if (issuedClaims(state) < state.liabilitiesOutstanding) {
      out.push({
        name: 'issue_authorized',
        next: {
          ...state,
          step: n,
          claims: [
            ...state.claims,
            { claimId: `c${n}`, liabilityRef: liability, issuerAuthorized: true, status: 'ISSUED' },
          ],
        },
      });
    }
    const open = state.claims.find((c) => c.status === 'ISSUED');
    if (open) {
      out.push({
        name: 'redeem',
        next: {
          ...state,
          step: n,
          liabilitiesOutstanding: state.liabilitiesOutstanding - 1,
          claims: state.claims.map((c) =>
            c.claimId === open.claimId ? { ...c, status: 'REDEEMED' } : c,
          ),
        },
      });
    }
    return out;
  },
};

export function modelCheckInstitutionalDepositClaims(): ModelCheckResult {
  const result = exploreModel(institutionalDepositClaimModel);
  requireVerified(result);
  return result;
}