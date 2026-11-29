import type { InstitutionalIntelligenceContext } from './types.ts';
import { ACCESS_DENIAL_REASONS } from './taxonomy.ts';

export type InstitutionalAccessPurpose =
  | 'TREASURY_ANALYSIS'
  | 'CASH_FLOW_FORECAST'
  | 'ROUTE_OPTIMIZATION'
  | 'ANOMALY_INVESTIGATION'
  | 'POLICY_ANALYSIS';

export type HeliosInstitutionalAccessRequest = {
  readonly institutionId: string;
  readonly agentId: string;
  readonly purpose: InstitutionalAccessPurpose;
  readonly requestedAccountRefs: readonly string[];
  readonly discloseToExternalModel: boolean;
  readonly mandateRefs: readonly string[];
  readonly retentionDays: number;
};

export type HeliosInstitutionalAccessDecision = {
  readonly permitted: boolean;
  readonly denialReason: (typeof ACCESS_DENIAL_REASONS)[keyof typeof ACCESS_DENIAL_REASONS] | null;
  readonly disclosedAccountRefs: readonly string[];
  readonly minimumNecessary: true;
};

export function evaluateHeliosInstitutionalAccess(
  context: InstitutionalIntelligenceContext,
  request: HeliosInstitutionalAccessRequest,
): HeliosInstitutionalAccessDecision {
  if (request.institutionId !== context.institutionId) {
    return Object.freeze({
      permitted: false,
      denialReason: ACCESS_DENIAL_REASONS.TENANT_MISMATCH,
      disclosedAccountRefs: Object.freeze([]),
      minimumNecessary: true,
    });
  }

  if (request.discloseToExternalModel) {
    return Object.freeze({
      permitted: false,
      denialReason: ACCESS_DENIAL_REASONS.EXTERNAL_MODEL_DISCLOSURE_FORBIDDEN,
      disclosedAccountRefs: Object.freeze([]),
      minimumNecessary: true,
    });
  }

  if (!request.mandateRefs.includes(context.agentMandateRef)) {
    return Object.freeze({
      permitted: false,
      denialReason: ACCESS_DENIAL_REASONS.MANDATE_EXCEEDED,
      disclosedAccountRefs: Object.freeze([]),
      minimumNecessary: true,
    });
  }

  if (request.retentionDays > 90) {
    return Object.freeze({
      permitted: false,
      denialReason: ACCESS_DENIAL_REASONS.RETENTION_POLICY_VIOLATION,
      disclosedAccountRefs: Object.freeze([]),
      minimumNecessary: true,
    });
  }

  const allowed = new Set(context.authorizedFinancialAccounts);
  const unauthorized = request.requestedAccountRefs.filter((ref) => !allowed.has(ref));
  if (unauthorized.length > 0) {
    return Object.freeze({
      permitted: false,
      denialReason: ACCESS_DENIAL_REASONS.ACCOUNT_NOT_AUTHORIZED,
      disclosedAccountRefs: Object.freeze([]),
      minimumNecessary: true,
    });
  }

  const disclosed = request.requestedAccountRefs.filter((ref) => allowed.has(ref));
  return Object.freeze({
    permitted: true,
    denialReason: null,
    disclosedAccountRefs: Object.freeze(disclosed),
    minimumNecessary: true,
  });
}