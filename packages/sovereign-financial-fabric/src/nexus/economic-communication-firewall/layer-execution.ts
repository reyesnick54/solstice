import { isFunctionalMessageType } from '../economic-message-protocol/message-type-registry.ts';
import type { EcfEvaluationInput, EcfKernelPort, EcfLayerResult, EcfRiskEnginePort } from './types.ts';

const FINANCIAL_MESSAGE_TYPES = new Set([
  'PAYMENT_REQUEST',
  'INVOICE',
  'SETTLEMENT_RECEIPT',
  'SETTLEMENT_CERTIFICATE',
]);

export function evaluateExecutionLayer(input: {
  readonly evaluation: EcfEvaluationInput;
  readonly kernel: EcfKernelPort;
  readonly risk: EcfRiskEnginePort;
  readonly amountMinor: string | null;
}): EcfLayerResult {
  const envelope = input.evaluation.economicEnvelope;
  if (envelope === null) {
    return Object.freeze({ ok: true, layer: 'EXECUTION', reasonCodes: ['EXECUTION_SKIPPED_NON_FINANCIAL'] });
  }

  const reasons: string[] = [];
  if (isFunctionalMessageType(envelope.messageType) || FINANCIAL_MESSAGE_TYPES.has(envelope.messageType)) {
    reasons.push('KERNEL_SPINE_REQUIRED');
    if (!input.kernel.requiresKernelForMessage(envelope.messageType)) {
      return Object.freeze({ ok: false, layer: 'EXECUTION', reasonCodes: ['KERNEL_GATING_MISCONFIGURED'] });
    }
  }

  const risk = input.risk.assess({
    messageType: envelope.messageType,
    amountMinor: input.amountMinor,
    counterpartyRef: envelope.senderIdentityRef,
  });
  if (risk.classification === 'BLOCKED') {
    return Object.freeze({
      ok: false,
      layer: 'EXECUTION',
      reasonCodes: ['RISK_ENGINE_BLOCK', risk.reasonCode],
    });
  }
  if (risk.classification === 'HIGH') {
    reasons.push('RISK_ENGINE_HIGH');
  }

  reasons.push('EVIDENCE_GATED_SPENDABILITY');
  reasons.push('EXECUTION_AUTHORITY_INDEPENDENT');
  return Object.freeze({ ok: true, layer: 'EXECUTION', reasonCodes: reasons });
}