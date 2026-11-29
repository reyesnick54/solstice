import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';

import { ESC_MATERIAL_TERMS_DOMAIN } from './constants.ts';
import type { EconomicSettlementCapsule } from './types.ts';

export type EscMaterialTerms = {
  readonly actionIntentRef: string;
  readonly economicIntentCommitment: string;
  readonly authorizedPrincipalRef: string;
  readonly sourceAccountRef: string;
  readonly destinationAccountRef: string;
  readonly sourceAssetId: string;
  readonly destinationAssetId: string;
  readonly sourceAmountMinor: string;
  readonly minimumDestinationAmountMinor: string;
  readonly maximumAuthorizedFeesMinor: string;
  readonly maximumAcceptableSlippageBps: string;
  readonly executableQuoteRef: string | null;
  readonly quoteExpiresAt: string | null;
  readonly settlementRouteRef: string;
  readonly capsuleExpiresAt: string;
};

export function extractMaterialTerms(capsule: EconomicSettlementCapsule): EscMaterialTerms {
  return Object.freeze({
    actionIntentRef: capsule.actionIntentRef,
    economicIntentCommitment: capsule.economicIntentCommitment,
    authorizedPrincipalRef: capsule.authorizedPrincipalRef,
    sourceAccountRef: capsule.sourceAccountRef,
    destinationAccountRef: capsule.destinationAccountRef,
    sourceAssetId: capsule.sourceAsset.assetId,
    destinationAssetId: capsule.destinationAsset.assetId,
    sourceAmountMinor: capsule.sourceAmountMinor,
    minimumDestinationAmountMinor: capsule.minimumDestinationAmountMinor,
    maximumAuthorizedFeesMinor: capsule.maximumAuthorizedFeesMinor,
    maximumAcceptableSlippageBps: capsule.maximumAcceptableSlippageBps,
    executableQuoteRef: capsule.executableQuoteRef,
    quoteExpiresAt: capsule.quoteExpiresAt,
    settlementRouteRef: capsule.settlementRouteRef,
    capsuleExpiresAt: capsule.capsuleExpiresAt,
  });
}

export function materialTermsCommitment(terms: EscMaterialTerms): string {
  return commitCanonical({
    domain: ESC_MATERIAL_TERMS_DOMAIN,
    terms,
  });
}

export function capsuleBodyCommitment(capsule: Omit<EconomicSettlementCapsule, 'capsuleCommitmentId' | 'principalSignatureHex'>): string {
  return commitCanonical({
    domain: 'SFF_SETTLEMENT_CAPSULE_V1',
    schemaVersion: capsule.schemaVersion,
    protocolVersion: capsule.protocolVersion,
    capsuleId: capsule.capsuleId,
    correlation: capsule.correlation,
    replay: capsule.replay,
    actionIntentRef: capsule.actionIntentRef,
    economicIntentCommitment: capsule.economicIntentCommitment,
    authorizedPrincipalRef: capsule.authorizedPrincipalRef,
    authorizedAgentRef: capsule.authorizedAgentRef,
    sourceAccountRef: capsule.sourceAccountRef,
    destinationAccountRef: capsule.destinationAccountRef,
    sourceAsset: capsule.sourceAsset,
    destinationAsset: capsule.destinationAsset,
    sourceAmountMinor: capsule.sourceAmountMinor,
    minimumDestinationAmountMinor: capsule.minimumDestinationAmountMinor,
    maximumAuthorizedFeesMinor: capsule.maximumAuthorizedFeesMinor,
    maximumAcceptableSlippageBps: capsule.maximumAcceptableSlippageBps,
    executableQuoteRef: capsule.executableQuoteRef,
    quoteExpiresAt: capsule.quoteExpiresAt,
    settlementRouteRef: capsule.settlementRouteRef,
    settlementDependencies: capsule.settlementDependencies,
    liquidityReservationRefs: capsule.liquidityReservationRefs,
    complianceEvidenceCommitment: capsule.complianceEvidenceCommitment,
    institutionalPolicyCommitment: capsule.institutionalPolicyCommitment,
    executionAuthorizationRef: capsule.executionAuthorizationRef,
    materialTermsCommitment: capsule.materialTermsCommitment,
    tenantId: capsule.tenantId,
    idempotencyKey: capsule.idempotencyKey,
    createdAt: capsule.createdAt,
    capsuleExpiresAt: capsule.capsuleExpiresAt,
    lifecycleStatus: capsule.lifecycleStatus,
    authorizationBindingDigest: capsule.authorizationBindingDigest,
    atlasSettlementCertificateRef: capsule.atlasSettlementCertificateRef,
    nexusMessageSlotRef: capsule.nexusMessageSlotRef,
  });
}

export function deriveCapsuleId(material: EscMaterialTerms, tenantId: string, nonce: string): string {
  return commitCanonical({
    domain: 'sunrey.prism.esc.capsule-id.v1',
    material,
    tenantId,
    nonce,
  }).slice(0, 32);
}

export function authorizationBindingDigest(
  materialTermsCommitment: string,
  executionAuthorizationRef: string,
): string {
  return commitCanonical({
    domain: 'sunrey.prism.esc.authorization-binding.v1',
    materialTermsCommitment,
    executionAuthorizationRef,
  });
}

export function materialChangeInvalidatesAuthorization(
  prior: EscMaterialTerms,
  next: EscMaterialTerms,
  priorAuthorizationRef: string | null,
  nextAuthorizationRef: string | null,
): boolean {
  const priorDigest = materialTermsCommitment(prior);
  const nextDigest = materialTermsCommitment(next);
  if (priorDigest !== nextDigest) {
    return true;
  }
  if (priorAuthorizationRef !== nextAuthorizationRef) {
    return true;
  }
  return false;
}