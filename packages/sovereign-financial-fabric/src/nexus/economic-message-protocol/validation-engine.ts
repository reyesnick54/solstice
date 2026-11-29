import { classifyEconomicMessage } from './classification.ts';
import { isTerminalEmpLifecycle } from './lifecycle.ts';
import { isEconomicMessageType, lookupMessageTypeEntry } from './message-type-registry.ts';
import { defaultEmpSchemaRegistry } from './schema-registry.ts';
import type { EmpDecryptedPayload, EmpValidationContext, EmpValidationResult, NexusEconomicMessageEnvelope } from './types.ts';

function parseInstant(iso: string): number {
  return Date.parse(iso);
}

export class EconomicMessageValidationEngine {
  readonly registry;

  constructor(registry = defaultEmpSchemaRegistry) {
    this.registry = registry;
  }

  validateEnvelope(
    envelope: NexusEconomicMessageEnvelope,
    ctx: EmpValidationContext,
    decryptedPayload?: EmpDecryptedPayload,
  ): EmpValidationResult {
    if (envelope.protocolVersion !== '3.0.0') {
      return { ok: false, code: 'UNSUPPORTED_PROTOCOL_VERSION', message: envelope.protocolVersion };
    }
    if (!isEconomicMessageType(envelope.messageType)) {
      return { ok: false, code: 'UNKNOWN_MESSAGE_TYPE', message: envelope.messageType };
    }
    try {
      this.registry.assertKnownMessageType(envelope.messageType);
    } catch {
      return { ok: false, code: 'UNKNOWN_MESSAGE_TYPE', message: envelope.messageType };
    }
    if (!ctx.senderAuthenticated) {
      return { ok: false, code: 'SENDER_NOT_AUTHENTICATED', message: envelope.senderIdentityRef };
    }
    if (!ctx.recipientScopeValid) {
      return { ok: false, code: 'INVALID_RECIPIENT_SCOPE', message: envelope.recipientScopeRef };
    }
    if (!ctx.communicationPermissionGranted) {
      return { ok: false, code: 'COMMUNICATION_DENIED', message: envelope.recipientScopeRef };
    }
    if (parseInstant(ctx.nowUtc) >= parseInstant(envelope.expiresAt)) {
      return { ok: false, code: 'EXPIRED', message: envelope.messageId };
    }
    if (ctx.consumedNonces.has(envelope.nonce)) {
      return { ok: false, code: 'REPLAY_DETECTED', message: envelope.nonce };
    }
  if (!envelope.payloadCommitmentId || envelope.payloadCommitmentId.length < 16) {
      return { ok: false, code: 'PAYLOAD_INTEGRITY', message: 'missing payload commitment' };
    }
    const entry = lookupMessageTypeEntry(envelope.messageType);
    if (entry.requiresSignatureBinding && !envelope.signatureBindingDigest) {
      return { ok: false, code: 'SIGNATURE_REQUIRED', message: envelope.messageType };
    }
    if (decryptedPayload && !this.registry.isCompatible(envelope.messageType, decryptedPayload.payloadSchema)) {
      return { ok: false, code: 'SCHEMA_MISMATCH', message: decryptedPayload.payloadSchema };
    }
    if (isTerminalEmpLifecycle(envelope.lifecycleState) && envelope.lifecycleState === 'EXPIRED') {
      return { ok: false, code: 'LIFECYCLE_EXPIRED', message: envelope.messageId };
    }
    const classification = classifyEconomicMessage(envelope.messageType, decryptedPayload);
    const normalized: NexusEconomicMessageEnvelope = Object.freeze({
      ...envelope,
      classification,
    });
    return { ok: true, envelope: normalized };
  }
}

export const defaultEmpValidationEngine = new EconomicMessageValidationEngine();