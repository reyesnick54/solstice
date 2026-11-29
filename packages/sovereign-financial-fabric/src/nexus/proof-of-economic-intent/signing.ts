import {
  PEI_SCHEMA_VERSION,
  PEI_SIGNATURE_ALGORITHM,
  PEI_SIGNATURE_DOMAIN,
} from './constants.ts';
import { buildIntentCommitmentMaterial, deriveProofId, intentCommitmentId } from './commitment.ts';
import { canonicalEconomicTermsCommitment } from './economic-terms.ts';
import { peiSimulationHmacHex, peiSimulationVerifyHmac } from './crypto.ts';
import type { PeiBuildInput, PeiSigningCredential, ProofOfEconomicIntent } from './types.ts';

export function peiSignatureMaterial(proof: ProofOfEconomicIntent): string {
  return JSON.stringify({
    domain: PEI_SIGNATURE_DOMAIN,
    proofId: proof.proofId,
    intentCommitmentId: proof.intentCommitmentId,
    economicTermsCommitment: proof.economicTermsCommitment,
    verificationClassification: proof.verificationClassification,
    signerRef: proof.authorizedSignerRef,
    keyVersion: proof.signingKeyVersion,
    isNotExecutionAuthority: true,
  });
}

export function signProofOfEconomicIntent(
  input: PeiBuildInput,
  credential: PeiSigningCredential,
): ProofOfEconomicIntent {
  if (credential.principalId !== input.controllingPrincipalRef) {
    throw new Error('principal signing credential mismatch');
  }
  if (
    credential.audience.audienceId !== input.permittedAudience.audienceId ||
    credential.audience.tenantId !== input.permittedAudience.tenantId ||
    credential.audience.domainId !== input.permittedAudience.domainId
  ) {
    throw new Error('audience credential mismatch');
  }

  const economicTermsCommitment = canonicalEconomicTermsCommitment(input.economicTerms);
  const material = buildIntentCommitmentMaterial({
    domainId: input.domainId,
    economicMessageRef: input.economicMessageRef,
    economicPayloadCommitment: input.economicPayloadCommitment,
    originatingIdentityRef: input.originatingIdentityRef,
    controllingPrincipalRef: input.controllingPrincipalRef,
    mandateRef: input.mandateRef,
    mandateVersion: input.mandateVersion,
    policyCommitment: input.policyCommitment,
    economicTerms: input.economicTerms,
    permittedAudience: input.permittedAudience,
    intendedCounterpartyRef: input.intendedCounterpartyRef,
    replay: input.replay,
    notBefore: input.notBefore ?? null,
  });
  const commitment = intentCommitmentId(material);
  const proofId = input.proofId ?? deriveProofId(commitment, input.domainId);

  const unsigned: ProofOfEconomicIntent = Object.freeze({
    schemaVersion: PEI_SCHEMA_VERSION,
    protocolVersion: material.protocolVersion,
    proofId,
    domainId: input.domainId,
    economicMessageRef: input.economicMessageRef,
    economicPayloadCommitment: input.economicPayloadCommitment,
    originatingIdentityRef: input.originatingIdentityRef,
    controllingPrincipalRef: input.controllingPrincipalRef,
    authorizedSignerRef: credential.signerRef,
    signingKeyId: credential.keyId,
    signingKeyVersion: credential.keyVersion,
    economicActionClassification: input.economicActionClassification,
    mandateRef: input.mandateRef,
    mandateVersion: input.mandateVersion,
    policyRef: input.policyRef,
    policyCommitment: input.policyCommitment,
    intendedCounterpartyRef: input.intendedCounterpartyRef,
    permittedAudience: input.permittedAudience,
    economicTermsCommitment,
    actionIntentRef: input.actionIntentRef ?? null,
    correlation: Object.freeze({
      ...input.correlation,
      proofOfEconomicIntentId: proofId,
    }),
    replay: input.replay,
    notBefore: input.notBefore ?? null,
    createdAt: input.createdAt,
    intentCommitmentId: commitment,
    signatureAlgorithm: PEI_SIGNATURE_ALGORITHM,
    digitalSignatureHex: '',
    evidenceRefs: Object.freeze([...(input.evidenceRefs ?? [])]),
    verificationClassification: input.verificationClassification,
    consumptionMode: input.consumptionMode,
    consumptionLimit: input.consumptionLimit ?? null,
    isNotExecutionAuthority: true,
  });

  const signatureHex = peiSimulationHmacHex(credential.secretUtf8, peiSignatureMaterial(unsigned));
  return Object.freeze({
    ...unsigned,
    digitalSignatureHex: signatureHex,
  });
}

export function verifyPeiSignature(proof: ProofOfEconomicIntent, credential: PeiSigningCredential): boolean {
  if (credential.signerRef !== proof.authorizedSignerRef) {
    return false;
  }
  return peiSimulationVerifyHmac(credential.secretUtf8, peiSignatureMaterial(proof), proof.digitalSignatureHex);
}