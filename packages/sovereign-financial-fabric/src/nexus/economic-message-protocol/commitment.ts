import { domainSeparatedSffHash, objectCommitmentId } from '@solstice/sff-shared-foundations';

import { EMP_PAYLOAD_COMMITMENT_DOMAIN, EMP_SCHEMA_VERSION } from './constants.ts';
import type { EmpDecryptedPayload, NexusEconomicMessageEnvelope } from './types.ts';

export function empPayloadCommitmentId(payload: EmpDecryptedPayload | Record<string, unknown>): string {
  const record = { schemaVersion: EMP_SCHEMA_VERSION, ...payload };
  return objectCommitmentId(EMP_PAYLOAD_COMMITMENT_DOMAIN, record);
}

export function empEnvelopeCommitmentMaterial(envelope: Omit<NexusEconomicMessageEnvelope, 'signatureBindingDigest'>): string {
  const material = {
    messageId: envelope.messageId,
    conversationId: envelope.conversationId,
    messageType: envelope.messageType,
    senderIdentityRef: envelope.senderIdentityRef,
    recipientScopeRef: envelope.recipientScopeRef,
    payloadCommitmentId: envelope.payloadCommitmentId,
    correlationId: envelope.correlationId,
    nonce: envelope.nonce,
    createdAt: envelope.createdAt,
    expiresAt: envelope.expiresAt,
    previousMessageRef: envelope.previousMessageRef,
    economicObjectRef: envelope.economicObjectRef,
    authorizationRef: envelope.authorizationRef,
  };
  return domainSeparatedSffHash('SFF_NEXUS_ECONOMIC_MESSAGE_V1', material);
}

export function deriveEmpSignatureBindingDigest(
  envelope: Omit<NexusEconomicMessageEnvelope, 'signatureBindingDigest'>,
  signerPublicKeyDigest: string,
): string {
  const base = empEnvelopeCommitmentMaterial(envelope);
  return domainSeparatedSffHash('SFF_NEXUS_ECONOMIC_MESSAGE_V1', {
    baseCommitment: base,
    signerPublicKeyDigest,
  });
}