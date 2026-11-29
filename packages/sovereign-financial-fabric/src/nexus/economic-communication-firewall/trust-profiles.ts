import type { EcfRiskClassification } from './types.ts';

export type EconomicCounterpartyTrustProfile = {
  readonly counterpartyRef: string;
  readonly verifiedIdentityClass: 'INSTITUTION' | 'MERCHANT' | 'HUMAN' | 'AI_AGENT' | 'MACHINE' | 'UNKNOWN';
  readonly authorizedCommercialRelationship: boolean;
  readonly credentialFreshness: 'FRESH' | 'STALE' | 'REVOKED';
  readonly knownBeneficiaryRefs: ReadonlySet<string>;
  readonly disputeCount: number;
  readonly institutionRiskRestriction: string | null;
  /** Informational only — never substitutes mandatory verification. */
  readonly informationalTrustIndicator: number;
};

export function assessTrustProfile(profile: EconomicCounterpartyTrustProfile): {
  readonly elevatedRisk: boolean;
  readonly reasonCodes: readonly string[];
} {
  const reasons: string[] = [];
  if (profile.credentialFreshness === 'REVOKED') {
    reasons.push('COUNTERPARTY_CREDENTIAL_REVOKED');
  }
  if (profile.credentialFreshness === 'STALE') {
    reasons.push('COUNTERPARTY_CREDENTIAL_STALE');
  }
  if (!profile.authorizedCommercialRelationship) {
    reasons.push('NO_AUTHORIZED_COMMERCIAL_RELATIONSHIP');
  }
  if (profile.disputeCount > 0) {
    reasons.push('COUNTERPARTY_DISPUTE_HISTORY');
  }
  if (profile.institutionRiskRestriction !== null) {
    reasons.push('INSTITUTION_RISK_RESTRICTION');
  }
  return Object.freeze({
    elevatedRisk: reasons.length > 0,
    reasonCodes: reasons,
  });
}

export function mapTrustToRisk(
  profile: EconomicCounterpartyTrustProfile,
  elevated: boolean,
): EcfRiskClassification {
  if (profile.credentialFreshness === 'REVOKED') {
    return 'BLOCKED';
  }
  if (elevated || profile.disputeCount >= 3) {
    return 'HIGH';
  }
  if (!profile.authorizedCommercialRelationship) {
    return 'ELEVATED';
  }
  return 'LOW';
}