import type { UtcInstant } from '@solstice/domain';

import { asSff3CorrelationId, type Sff3CorrelationId } from '../correlation/index.ts';
import { SFF3_ECONOMIC_CONTEXT_SCHEMA, type Sff3EconomicContext } from './types.ts';

export type BuildSff3EconomicContextInput = {
  readonly correlationId: string;
  readonly createdAt: UtcInstant;
  readonly economicActorRef: string;
  readonly controllingPrincipalRef: string;
  readonly economicIdentityRef: string;
  readonly permissionRefs?: readonly string[];
  readonly economicActionRef: string;
  readonly financialAccountRef?: string;
  readonly nativeWalletRef?: string;
  readonly productiveAssetRef?: string;
  readonly economicRightsRefs?: readonly string[];
  readonly commercialAgreementRef?: string;
  readonly authorizationEvidenceRefs?: readonly string[];
  readonly settlementEvidenceRefs?: readonly string[];
  readonly economicContributionEvidenceRefs?: readonly string[];
  readonly applicablePolicyRefs?: readonly string[];
  readonly informationConsentRef?: string;
  readonly vaultObjectRef?: string;
  readonly claimFingerprint?: string;
};

function optionalField<K extends string, V>(key: K, value: V | undefined): Partial<Record<K, V>> {
  return value === undefined ? {} : ({ [key]: value } as Partial<Record<K, V>>);
}

export function buildSff3EconomicContext(input: BuildSff3EconomicContextInput): Sff3EconomicContext {
  const correlationId = asSff3CorrelationId(input.correlationId);
  return Object.freeze({
    schemaVersion: SFF3_ECONOMIC_CONTEXT_SCHEMA.schemaVersion,
    correlationId,
    createdAt: input.createdAt,
    economicActorRef: input.economicActorRef,
    controllingPrincipalRef: input.controllingPrincipalRef,
    economicIdentityRef: input.economicIdentityRef,
    permissionRefs: Object.freeze(input.permissionRefs ?? []),
    economicActionRef: input.economicActionRef,
    economicRightsRefs: Object.freeze(input.economicRightsRefs ?? []),
    authorizationEvidenceRefs: Object.freeze(input.authorizationEvidenceRefs ?? []),
    settlementEvidenceRefs: Object.freeze(input.settlementEvidenceRefs ?? []),
    economicContributionEvidenceRefs: Object.freeze(input.economicContributionEvidenceRefs ?? []),
    applicablePolicyRefs: Object.freeze(input.applicablePolicyRefs ?? []),
    ...optionalField('financialAccountRef', input.financialAccountRef),
    ...optionalField('nativeWalletRef', input.nativeWalletRef),
    ...optionalField('productiveAssetRef', input.productiveAssetRef),
    ...optionalField('commercialAgreementRef', input.commercialAgreementRef),
    ...optionalField('informationConsentRef', input.informationConsentRef),
    ...optionalField('vaultObjectRef', input.vaultObjectRef),
    ...optionalField('claimFingerprint', input.claimFingerprint),
  });
}

export function economicContextCorrelationId(ctx: Sff3EconomicContext): Sff3CorrelationId {
  return ctx.correlationId;
}