import { PEI_SCHEMA_VERSION } from './constants.ts';
import {
  buildIntentCommitmentMaterial,
  intentCommitmentId,
} from './commitment.ts';
import { canonicalEconomicTermsCommitment } from './economic-terms.ts';
import { verifyPeiSignature } from './signing.ts';
import type { PeiSigningCredential, PeiVerificationContext, PeiVerificationResult, ProofOfEconomicIntent } from './types.ts';
import type { CanonicalEconomicTerms } from './types.ts';

function instantBefore(now: string, target: string): boolean {
  return Date.parse(now) < Date.parse(target);
}

function instantAfter(now: string, target: string): boolean {
  return Date.parse(now) > Date.parse(target);
}

export function verifyProofOfEconomicIntent(input: {
  readonly proof: ProofOfEconomicIntent;
  readonly credential: PeiSigningCredential;
  readonly context: PeiVerificationContext;
  readonly economicTerms: CanonicalEconomicTerms;
}): PeiVerificationResult {
  const { proof, credential, context, economicTerms } = input;
  const reasons: string[] = [];

  if (proof.schemaVersion !== PEI_SCHEMA_VERSION) {
    reasons.push('SCHEMA_VERSION_UNSUPPORTED');
  }
  if (proof.isNotExecutionAuthority !== true) {
    reasons.push('PROOF_MUST_NOT_BE_EXECUTION_AUTHORITY');
  }
  if (proof.verificationClassification === 'EXECUTION_AUTHORITY_REFERENCE') {
    reasons.push('CLASSIFICATION_IS_NOT_FINANCIAL_AUTHORITY');
  }

  const termsCommitment = canonicalEconomicTermsCommitment(economicTerms);
  const commitmentIntact = termsCommitment === proof.economicTermsCommitment;
  if (!commitmentIntact) {
    reasons.push('ECONOMIC_TERMS_COMMITMENT_MISMATCH');
  }

  const material = buildIntentCommitmentMaterial({
    domainId: proof.domainId,
    economicMessageRef: proof.economicMessageRef,
    economicPayloadCommitment: proof.economicPayloadCommitment,
    originatingIdentityRef: proof.originatingIdentityRef,
    controllingPrincipalRef: proof.controllingPrincipalRef,
    mandateRef: proof.mandateRef,
    mandateVersion: proof.mandateVersion,
    policyCommitment: proof.policyCommitment,
    economicTerms,
    permittedAudience: proof.permittedAudience,
    intendedCounterpartyRef: proof.intendedCounterpartyRef,
    replay: proof.replay,
    notBefore: proof.notBefore,
  });
  const expectedCommitment = intentCommitmentId(material);
  if (expectedCommitment !== proof.intentCommitmentId) {
    reasons.push('INTENT_COMMITMENT_MISMATCH');
  }

  const signatureValid = verifyPeiSignature(proof, credential);
  if (!signatureValid) {
    reasons.push('SIGNATURE_INVALID');
  }

  const audienceBound =
    proof.permittedAudience.audienceId === context.expectedAudienceId &&
    proof.permittedAudience.tenantId === context.tenantId &&
    proof.permittedAudience.domainId === context.domainId;
  if (!audienceBound) {
    reasons.push('AUDIENCE_OR_DOMAIN_MISMATCH');
  }

  if (proof.domainId !== context.domainId) {
    reasons.push('CROSS_DOMAIN_REPLAY');
  }

  const notBeforeOk = proof.notBefore === null || !instantBefore(context.nowUtc, proof.notBefore);
  if (!notBeforeOk) {
    reasons.push('NOT_YET_VALID');
  }

  const notExpired = !instantAfter(context.nowUtc, proof.replay.expiresAt);
  if (!notExpired) {
    reasons.push('PROOF_EXPIRED');
  }

  const nonceOwner = context.nonceRegistry?.get(proof.replay.nonce);
  const nonceOk = nonceOwner === undefined || nonceOwner === proof.proofId;
  if (!nonceOk) {
    reasons.push('NONCE_REPLAY');
  }

  let messageIntegrity = true;
  if (context.economicMessageBodyCommitment !== undefined) {
    messageIntegrity = context.economicMessageBodyCommitment === proof.economicPayloadCommitment;
    if (!messageIntegrity) {
      reasons.push('ORIGINAL_MESSAGE_INTEGRITY_FAILURE');
    }
  }

  if (
    context.expectedPolicyCommitment !== undefined &&
    context.expectedPolicyCommitment !== proof.policyCommitment
  ) {
    reasons.push('POLICY_SUBSTITUTION');
  }

  const notRevoked = !context.revokedProofIds?.has(proof.proofId);
  if (!notRevoked) {
    reasons.push('PROOF_REVOKED');
  }
  if (context.revokedKeyIds?.has(proof.signingKeyId)) {
    reasons.push('SIGNING_KEY_REVOKED');
  }

  const mandateRevoked = context.revokedMandateRefs?.has(proof.mandateRef) === true;
  const mandateInScope = context.mandateActive !== false && !mandateRevoked;
  if (context.mandateActive === false) {
    reasons.push('MANDATE_OUT_OF_SCOPE');
  }
  if (mandateRevoked) {
    reasons.push('MANDATE_REVOKED');
  }

  if (context.signerAuthorized === false) {
    reasons.push('SIGNER_NOT_AUTHORIZED');
  }

  if (proof.verificationClassification === 'INVALID' || proof.verificationClassification === 'REVOKED') {
    reasons.push('CLASSIFICATION_INVALID');
  }

  const historicallyValid =
    signatureValid &&
    commitmentIntact &&
    expectedCommitment === proof.intentCommitmentId &&
    proof.isNotExecutionAuthority === true;

  const executionEligible =
    historicallyValid &&
    notExpired &&
    notRevoked &&
    mandateInScope &&
    audienceBound &&
    commitmentIntact &&
    signatureValid &&
    messageIntegrity &&
    context.signerAuthorized !== false &&
    context.revokedKeyIds?.has(proof.signingKeyId) !== true &&
    proof.verificationClassification !== 'INVALID' &&
    proof.verificationClassification !== 'REVOKED' &&
    proof.verificationClassification !== 'EXECUTION_AUTHORITY_REFERENCE';

  return Object.freeze({
    valid: reasons.length === 0,
    historicallyValid,
    executionEligible,
    reasons: Object.freeze(reasons),
    commitmentIntact,
    signatureValid,
    audienceBound,
    mandateInScope,
    notExpired,
    notRevoked,
    messageIntegrity,
    isExecutionAuthority: false,
  });
}