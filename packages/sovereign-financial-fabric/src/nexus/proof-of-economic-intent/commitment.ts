import { PEI_PROTOCOL_VERSION, PEI_SCHEMA_VERSION } from './constants.ts';
import { canonicalEconomicTermsCommitment } from './economic-terms.ts';
import { peiObjectCommitment } from './crypto.ts';
import type { CanonicalEconomicTerms, PeiPermittedAudience, PeiReplayFields } from './types.ts';

export type IntentCommitmentMaterial = {
  readonly protocolVersion: string;
  readonly domainId: string;
  readonly economicMessageRef: string;
  readonly economicPayloadCommitment: string;
  readonly originatingIdentityRef: string;
  readonly controllingPrincipalRef: string;
  readonly mandateRef: string;
  readonly mandateVersion: string;
  readonly policyCommitment: string;
  readonly economicTermsCommitment: string;
  readonly permittedAudience: PeiPermittedAudience;
  readonly intendedCounterpartyRef: string;
  readonly nonce: string;
  readonly notBefore: string | null;
  readonly expiry: string;
};

export function buildIntentCommitmentMaterial(input: {
  readonly domainId: string;
  readonly economicMessageRef: string;
  readonly economicPayloadCommitment: string;
  readonly originatingIdentityRef: string;
  readonly controllingPrincipalRef: string;
  readonly mandateRef: string;
  readonly mandateVersion: string;
  readonly policyCommitment: string;
  readonly economicTerms: CanonicalEconomicTerms;
  readonly permittedAudience: PeiPermittedAudience;
  readonly intendedCounterpartyRef: string;
  readonly replay: PeiReplayFields;
  readonly notBefore: string | null;
}): IntentCommitmentMaterial {
  const economicTermsCommitment = canonicalEconomicTermsCommitment(input.economicTerms);
  return Object.freeze({
    protocolVersion: PEI_PROTOCOL_VERSION,
    domainId: input.domainId,
    economicMessageRef: input.economicMessageRef,
    economicPayloadCommitment: input.economicPayloadCommitment,
    originatingIdentityRef: input.originatingIdentityRef,
    controllingPrincipalRef: input.controllingPrincipalRef,
    mandateRef: input.mandateRef,
    mandateVersion: input.mandateVersion,
    policyCommitment: input.policyCommitment,
    economicTermsCommitment,
    permittedAudience: input.permittedAudience,
    intendedCounterpartyRef: input.intendedCounterpartyRef,
    nonce: input.replay.nonce,
    notBefore: input.notBefore ?? null,
    expiry: input.replay.expiresAt,
  });
}

export function intentCommitmentId(material: IntentCommitmentMaterial): string {
  return peiObjectCommitment('SFF_PROOF_OF_ECONOMIC_INTENT_V1', {
    schemaVersion: PEI_SCHEMA_VERSION,
    kind: 'INTENT_COMMITMENT_V1',
    protocolVersion: material.protocolVersion,
    domainIdentifier: material.domainId,
    economicMessageReference: material.economicMessageRef,
    identityReference: material.originatingIdentityRef,
    controllingPrincipal: material.controllingPrincipalRef,
    mandateReference: material.mandateRef,
    mandateVersion: material.mandateVersion,
    policyCommitment: material.policyCommitment,
    economicTerms: material.economicTermsCommitment,
    permittedAudience: material.permittedAudience,
    intendedCounterparty: material.intendedCounterpartyRef,
    nonce: material.nonce,
    notBefore: material.notBefore,
    expiry: material.expiry,
  });
}

export function deriveProofId(intentCommitment: string, domainId: string): string {
  return peiObjectCommitment('SFF_PROOF_OF_ECONOMIC_INTENT_V1', {
    kind: 'PROOF_ID_DERIVATION',
    domainId,
    intentCommitment,
  }).slice(0, 32);
}