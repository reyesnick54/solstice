import { classifyEconomicMessage } from './classification.ts';
import { empPayloadCommitmentId } from './commitment.ts';
import { EMP_PROTOCOL_VERSION, EMP_SCHEMA_VERSION } from './constants.ts';
import type { EconomicMessageType } from './message-type-registry.ts';
import type { EmpDecryptedPayload, NexusEconomicMessageEnvelope, NexusEmpEncryptedEnvelope } from './types.ts';

export type BuildEmpEnvelopeInput = {
  readonly messageId: string;
  readonly conversationId: string;
  readonly messageType: EconomicMessageType;
  readonly senderIdentityRef: string;
  readonly recipientScopeRef: string;
  readonly controllingPrincipalRef?: string | null;
  readonly decryptedPayload: EmpDecryptedPayload;
  readonly ciphertextRef: string;
  readonly correlationId: string;
  readonly previousMessageRef?: string | null;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly nonce: string;
  readonly signatureBindingDigest?: string | null;
  readonly economicObjectRef?: string | null;
  readonly authorizationRef?: string | null;
  readonly policyRef?: string | null;
  readonly settlementCapsuleRef?: string | null;
  readonly atlasSettlementCertificateRef?: string | null;
};

export function buildNexusEconomicMessageEnvelope(input: BuildEmpEnvelopeInput): NexusEconomicMessageEnvelope {
  const payloadCommitmentId = empPayloadCommitmentId(input.decryptedPayload);
  const encryptedPayload: NexusEmpEncryptedEnvelope = Object.freeze({
    ciphertextRef: input.ciphertextRef,
    contentEncoding: 'AES-GCM-SIMULATION',
    sealedAt: input.createdAt,
  });
  const classification = classifyEconomicMessage(input.messageType, input.decryptedPayload);
  return Object.freeze({
    schemaVersion: EMP_SCHEMA_VERSION,
    protocolVersion: EMP_PROTOCOL_VERSION,
    messageId: input.messageId,
    conversationId: input.conversationId,
    messageType: input.messageType,
    senderIdentityRef: input.senderIdentityRef,
    recipientScopeRef: input.recipientScopeRef,
    controllingPrincipalRef: input.controllingPrincipalRef ?? null,
    encryptedPayload,
    payloadCommitmentId,
    economicObjectRef: input.economicObjectRef ?? null,
    authorizationRef: input.authorizationRef ?? null,
    policyRef: input.policyRef ?? null,
    correlationId: input.correlationId,
    previousMessageRef: input.previousMessageRef ?? null,
    createdAt: input.createdAt,
    expiresAt: input.expiresAt,
    nonce: input.nonce,
    signatureBindingDigest: input.signatureBindingDigest ?? null,
    lifecycleState: 'ENCRYPTED',
    classification,
    settlementCapsuleRef: input.settlementCapsuleRef ?? null,
    atlasSettlementCertificateRef: input.atlasSettlementCertificateRef ?? null,
  });
}

export function routingMetadataFromEnvelope(envelope: NexusEconomicMessageEnvelope) {
  return Object.freeze({
    messageId: envelope.messageId,
    conversationId: envelope.conversationId,
    messageType: envelope.messageType,
    senderIdentityRef: envelope.senderIdentityRef,
    recipientScopeRef: envelope.recipientScopeRef,
    createdAt: envelope.createdAt,
    expiresAt: envelope.expiresAt,
    correlationId: envelope.correlationId,
    payloadCommitmentId: envelope.payloadCommitmentId,
    lifecycleState: envelope.lifecycleState,
  });
}