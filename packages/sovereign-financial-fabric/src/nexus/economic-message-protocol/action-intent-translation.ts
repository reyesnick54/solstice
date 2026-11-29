import { isFunctionalMessageType, lookupMessageTypeEntry } from './message-type-registry.ts';
import type {
  EmpActionIntentTranslationRequest,
  EmpActionIntentTranslationResult,
  EmpPaymentRequestPayload,
} from './types.ts';

/**
 * Produces candidate ActionIntent material only — never Execution Authority.
 */
export function translateEconomicMessageToActionIntent(
  request: EmpActionIntentTranslationRequest,
): EmpActionIntentTranslationResult {
  const { envelope, decryptedPayload, explicitUserAuthorizationRef } = request;
  const entry = lookupMessageTypeEntry(envelope.messageType);

  if (!entry.mayTranslateToActionIntent) {
    return { ok: false, code: 'TRANSLATION_NOT_PERMITTED', message: envelope.messageType };
  }
  if (!isFunctionalMessageType(envelope.messageType)) {
    return { ok: false, code: 'RESERVED_MESSAGE_TYPE', message: envelope.messageType };
  }
  if (!explicitUserAuthorizationRef && envelope.messageType === 'PAYMENT_REQUEST') {
    return {
      ok: false,
      code: 'EXPLICIT_AUTHORIZATION_REQUIRED',
      message: 'Payment requests do not move funds without independent user authorization',
    };
  }

  if (envelope.messageType === 'PAYMENT_REQUEST' && decryptedPayload.payloadSchema === 'sunrey.sff3.emp.payment-request.v1') {
    const pr = decryptedPayload as EmpPaymentRequestPayload;
    return {
      ok: true,
      candidateActionType: 'INITIATE_PAYMENT',
      idempotencyKey: `nexus-emp:${envelope.messageId}`,
      purposeCode: 'CUSTOMER_CROSS_BORDER_PAYMENT',
      actorId: envelope.senderIdentityRef,
      isCandidateOnly: true,
    };
  }

  if (envelope.messageType === 'ECONOMIC_INTENT_REFERENCE' && explicitUserAuthorizationRef) {
    return {
      ok: true,
      candidateActionType: 'CUSTOMER_TRANSFER',
      idempotencyKey: `nexus-emp:${envelope.messageId}`,
      purposeCode: 'CUSTOMER_TRANSFER',
      actorId: envelope.controllingPrincipalRef ?? envelope.senderIdentityRef,
      isCandidateOnly: true,
    };
  }

  return { ok: false, code: 'UNSUPPORTED_TRANSLATION', message: envelope.messageType };
}