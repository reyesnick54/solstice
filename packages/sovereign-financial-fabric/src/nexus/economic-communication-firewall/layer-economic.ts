import type { EmpPaymentRequestPayload } from '../economic-message-protocol/types.ts';
import { isFunctionalMessageType } from '../economic-message-protocol/message-type-registry.ts';
import { enforceCommunicationRestrictions } from './communication-restrictions.ts';
import { evaluatePaymentRequestSecurity } from './payment-request-security.ts';
import { compareTransactionIntent } from './transaction-intent-comparison.ts';
import { assessTrustProfile, mapTrustToRisk, type EconomicCounterpartyTrustProfile } from './trust-profiles.ts';
import type { EcfEvaluationInput, EcfLayerResult } from './types.ts';

function isPaymentPayload(
  payload: EcfEvaluationInput['decryptedPayload'],
): payload is EmpPaymentRequestPayload {
  return payload !== null && payload.payloadSchema === 'sunrey.sff3.emp.payment-request.v1';
}

export function evaluateEconomicLayer(
  input: EcfEvaluationInput,
  trustProfile: EconomicCounterpartyTrustProfile | null,
): EcfLayerResult & { readonly suspicious?: boolean; readonly risk?: string } {
  if (input.economicEnvelope === null) {
    return Object.freeze({ ok: true, layer: 'ECONOMIC', reasonCodes: ['ECONOMIC_SKIPPED_NO_MESSAGE'] });
  }

  const restriction = enforceCommunicationRestrictions(input.economicEnvelope, input.restrictions);
  if (!restriction.ok) {
    return Object.freeze({
      ok: false,
      layer: 'ECONOMIC',
      reasonCodes: restriction.reasonCodes,
    });
  }

  const reasonCodes: string[] = [];

  if (trustProfile !== null) {
    const trust = assessTrustProfile(trustProfile);
    if (trust.elevatedRisk) {
      reasonCodes.push(...trust.reasonCodes);
    }
  }

  if (!input.mandateActive && input.mandateRef !== null && isFunctionalMessageType(input.economicEnvelope.messageType)) {
    reasonCodes.push('MANDATE_INACTIVE');
  }

  if (input.settlementClaimed && input.settlementEvidenceRef === null) {
    reasonCodes.push('FALSE_SETTLEMENT_CLAIM');
  }

  if (isPaymentPayload(input.decryptedPayload)) {
    const pay = evaluatePaymentRequestSecurity({
      envelope: input.economicEnvelope,
      payload: input.decryptedPayload,
      seenInvoiceRefs: input.seenInvoiceRefs,
      authorizedContracts: input.authorizedContracts,
      nowUtc: input.nowUtc,
    });
    if (!pay.ok) {
      return Object.freeze({
        ok: false,
        layer: 'ECONOMIC',
        reasonCodes: pay.reasonCodes,
        suspicious: pay.suspicious,
      });
    }
    const intent = compareTransactionIntent(
      input.decryptedPayload,
      input.economicEnvelope.senderIdentityRef,
      input.authorizedContracts,
    );
    if (!intent.matched && input.authorizedContracts.length > 0) {
      return Object.freeze({
        ok: false,
        layer: 'ECONOMIC',
        reasonCodes: intent.divergenceCodes.length > 0 ? intent.divergenceCodes : ['TRANSACTION_INTENT_MISMATCH'],
        suspicious: true,
      });
    }
    if (pay.suspicious) {
      return Object.freeze({
        ok: true,
        layer: 'ECONOMIC',
        reasonCodes: ['PAYMENT_VERIFICATION_REQUIRED'],
        suspicious: true,
      });
    }
  }

  if (reasonCodes.length > 0) {
    return Object.freeze({
      ok: false,
      layer: 'ECONOMIC',
      reasonCodes,
      risk: trustProfile ? mapTrustToRisk(trustProfile, true) : 'ELEVATED',
    });
  }

  return Object.freeze({ ok: true, layer: 'ECONOMIC', reasonCodes: ['ECONOMIC_TERMS_OK'] });
}