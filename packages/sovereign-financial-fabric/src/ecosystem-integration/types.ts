import type { UtcInstant } from '@solstice/domain';

import type { Sff3CorrelationId } from '../correlation/index.ts';

export const SFF3_ECONOMIC_CONTEXT_SCHEMA = Object.freeze({
  schemaVersion: 'sunrey.sff3.economic-context.v1',
});

/**
 * Canonical SFF3 EconomicContext — links economic actors, permissions, evidence,
 * and settlement across sovereign fabric owners without becoming an authority.
 */
export type Sff3EconomicContext = {
  readonly schemaVersion: typeof SFF3_ECONOMIC_CONTEXT_SCHEMA.schemaVersion;
  readonly correlationId: Sff3CorrelationId;
  readonly createdAt: UtcInstant;
  readonly economicActorRef: string;
  readonly controllingPrincipalRef: string;
  readonly economicIdentityRef: string;
  readonly permissionRefs: readonly string[];
  readonly economicActionRef: string;
  readonly financialAccountRef?: string;
  readonly nativeWalletRef?: string;
  readonly productiveAssetRef?: string;
  readonly economicRightsRefs: readonly string[];
  readonly commercialAgreementRef?: string;
  readonly authorizationEvidenceRefs: readonly string[];
  readonly settlementEvidenceRefs: readonly string[];
  readonly economicContributionEvidenceRefs: readonly string[];
  readonly applicablePolicyRefs: readonly string[];
  readonly informationConsentRef?: string;
  readonly vaultObjectRef?: string;
  readonly claimFingerprint?: string;
};

export type EcosystemIntegrationAuditRow = {
  readonly subsystem: string;
  readonly component: string;
  readonly canonicalOwner: string;
  readonly integrationRole: string;
  readonly binding: 'WIRED' | 'PORT_ONLY' | 'DOCUMENTED' | 'GAP';
  readonly duplicateAuthority: boolean;
};

export type EcosystemDemonstrationReport = {
  readonly scenario: 'A' | 'B' | 'C' | 'D' | 'E';
  readonly ok: boolean;
  readonly notes: readonly string[];
  readonly unauthorizedIssuance: boolean;
  readonly duplicateClaimPrevented: boolean;
};

export type EcosystemAdversarialResult = {
  readonly id: string;
  readonly blocked: boolean;
  readonly code: string | null;
};

export type Sff3ActivationTier =
  | 'IMPLEMENTED'
  | 'SIMULATED'
  | 'SANDBOX_QUALIFIED'
  | 'PARTNER_CERTIFIED'
  | 'PRODUCTION_AUTHORIZED'
  | 'PRODUCTION_ACTIVE';

export type EcosystemCapabilityGateRow = {
  readonly subsystem: string;
  readonly capabilityRef: string;
  readonly tier: Sff3ActivationTier;
};