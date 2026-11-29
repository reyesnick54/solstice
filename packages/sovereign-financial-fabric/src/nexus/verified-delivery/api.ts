import type { DeliveryAttestation, DeliveryEvidencePolicy } from './types.ts';
import { evaluateDeliveryEvidence, type DeliveryVerificationContext, type DeliveryVerificationResult } from './verification-engine.ts';

export type EnterpriseDeliveryVerificationRequest = {
  readonly tenantId: string;
  readonly actorRef: string;
  readonly context: DeliveryVerificationContext;
  readonly attestations: readonly DeliveryAttestation[];
};

export type EnterpriseDeliveryVerificationResponse = {
  readonly requestId: string;
  readonly result: DeliveryVerificationResult;
  readonly policyCommitmentId: string;
};

export type MachineOperatorAttestationSubmitRequest = {
  readonly operatorRef: string;
  readonly attestation: DeliveryAttestation;
};

export type ExternalVerifierReviewRequest = {
  readonly verifierRef: string;
  readonly attestationIds: readonly string[];
  readonly policy: DeliveryEvidencePolicy;
  readonly context: DeliveryVerificationContext;
  readonly attestations: readonly DeliveryAttestation[];
};

export function verifyDeliveryForEnterprise(
  requestId: string,
  request: EnterpriseDeliveryVerificationRequest,
): EnterpriseDeliveryVerificationResponse {
  const result = evaluateDeliveryEvidence(request.context, request.attestations);
  return Object.freeze({
    requestId,
    result,
    policyCommitmentId: request.context.policy.policyCommitmentId,
  });
}

export function submitMachineOperatorAttestation(
  request: MachineOperatorAttestationSubmitRequest,
): { readonly accepted: boolean; readonly attestationId: string } {
  return Object.freeze({
    accepted: request.attestation.signerIdentityRef === request.operatorRef,
    attestationId: request.attestation.attestationId,
  });
}

export function externalVerifierReview(
  request: ExternalVerifierReviewRequest,
): DeliveryVerificationResult {
  const filtered = request.attestations.filter((a) => request.attestationIds.includes(a.attestationId));
  return evaluateDeliveryEvidence(request.context, filtered);
}