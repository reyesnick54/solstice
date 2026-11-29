import { translateEconomicMessageToActionIntent } from '../economic-message-protocol/action-intent-translation.ts';
import { defaultEmpValidationEngine } from '../economic-message-protocol/validation-engine.ts';
import type { EmpDecryptedPayload, EmpValidationContext, NexusEconomicMessageEnvelope } from '../economic-message-protocol/types.ts';
import { evaluateEconomicCommunicationFirewall } from './economic-communication-firewall.ts';
import { extractFinancialTermsFromPayload } from './financial-terms.ts';
import type { GatewayInboundKind } from './types.ts';

const SUPPORTED_GATEWAY_KINDS: ReadonlySet<GatewayInboundKind> = new Set([
  'HUMAN_PAYMENT_REQUEST',
  'SIGNED_INVOICE',
  'MERCHANT_PAYMENT_REQUEST',
  'ENTERPRISE_COMMERCIAL_AGREEMENT',
  'AGENT_COMMERCIAL_PROPOSAL',
  'MACHINE_SERVICE_REQUEST',
  'PRODUCTIVE_CAPACITY_RESERVATION',
  'VERIFIED_DELIVERY_MILESTONE',
]);

export type EconomicMessageToPaymentGatewayResult =
  | {
      readonly ok: true;
      readonly inboundKind: GatewayInboundKind;
      readonly idempotencyKey: string;
      readonly firewallClassification: string;
    }
  | { readonly ok: false; readonly code: string };

export function economicMessageToPaymentGateway(input: {
  readonly inboundKind: GatewayInboundKind;
  readonly envelope: NexusEconomicMessageEnvelope;
  readonly decryptedPayload: EmpDecryptedPayload;
  readonly validationContext: EmpValidationContext;
  readonly fundingSourceRef: string;
  readonly explicitUserAuthorizationRef: string | null;
  readonly agentMandateActive: boolean;
  readonly communicationCredentialValid: boolean;
}): EconomicMessageToPaymentGatewayResult {
  if (!SUPPORTED_GATEWAY_KINDS.has(input.inboundKind)) {
    return { ok: false, code: 'UNSUPPORTED_INBOUND_KIND' };
  }
  const validation = defaultEmpValidationEngine.validateEnvelope(
    input.envelope,
    input.validationContext,
    input.decryptedPayload,
  );
  if (!validation.ok) {
    return { ok: false, code: validation.code };
  }
  const firewall = evaluateEconomicCommunicationFirewall({
    envelope: input.envelope,
    decryptedPayload: input.decryptedPayload,
    agentMandateActive: input.agentMandateActive,
    communicationCredentialValid: input.communicationCredentialValid,
  });
  if (!firewall.ok) {
    return { ok: false, code: firewall.code };
  }
  if (!extractFinancialTermsFromPayload(input.envelope, input.decryptedPayload, input.fundingSourceRef)) {
    return { ok: false, code: 'FINANCIAL_TERMS_EXTRACTION_FAILED' };
  }
  const translation = translateEconomicMessageToActionIntent({
    envelope: input.envelope,
    decryptedPayload: input.decryptedPayload,
    explicitUserAuthorizationRef: input.explicitUserAuthorizationRef,
  });
  if (!translation.ok) {
    return { ok: false, code: translation.code };
  }
  return {
    ok: true,
    inboundKind: input.inboundKind,
    idempotencyKey: translation.idempotencyKey,
    firewallClassification: firewall.classification,
  };
}