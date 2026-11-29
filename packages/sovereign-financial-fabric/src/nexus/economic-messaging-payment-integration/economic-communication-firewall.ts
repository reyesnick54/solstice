import { lookupMessageTypeEntry } from '../economic-message-protocol/message-type-registry.ts';
import { sanitizeEconomicMessageForHelios } from '../economic-message-protocol/helios-safety.ts';
import type { EmpDecryptedPayload, NexusEconomicMessageEnvelope } from '../economic-message-protocol/types.ts';

export type EconomicCommunicationFirewallResult =
  | { readonly ok: true; readonly classification: string }
  | { readonly ok: false; readonly code: string; readonly detail: string };

export function evaluateEconomicCommunicationFirewall(input: {
  readonly envelope: NexusEconomicMessageEnvelope;
  readonly decryptedPayload: EmpDecryptedPayload | undefined;
  readonly agentMandateActive: boolean;
  readonly communicationCredentialValid: boolean;
}): EconomicCommunicationFirewallResult {
  if (!input.communicationCredentialValid) {
    return { ok: false, code: 'COMPROMISED_COMMUNICATION_CREDENTIAL', detail: 'credential invalid or revoked' };
  }
  const entry = lookupMessageTypeEntry(input.envelope.messageType);
  if (!entry.mayTranslateToActionIntent) {
    return {
      ok: false,
      code: 'ORDINARY_MESSAGE_NO_FINANCIAL_AUTHORITY',
      detail: input.envelope.messageType,
    };
  }
  const naturalLanguage =
    input.decryptedPayload?.payloadSchema === 'sunrey.sff3.emp.text-message.v1'
      ? (input.decryptedPayload as { bodyUtf8: string }).bodyUtf8
      : null;
  const helios = sanitizeEconomicMessageForHelios({
    messageType: input.envelope.messageType,
    structuredFields: input.decryptedPayload ? { ...input.decryptedPayload } : {},
    naturalLanguage,
  });
  if (!helios.safeForInference && naturalLanguage !== null) {
    return { ok: false, code: 'PROMPT_INJECTION_BLOCKED', detail: helios.strippedControlAttempts.join(',') };
  }
  if (
    input.envelope.messageType.startsWith('AGENT_') ||
    input.envelope.controllingPrincipalRef?.startsWith('agent:')
  ) {
    if (!input.agentMandateActive) {
      return { ok: false, code: 'REVOKED_AGENT_MANDATE', detail: 'agent mandate inactive' };
    }
  }
  return { ok: true, classification: entry.defaultClassification };
}