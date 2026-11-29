import type { NexusEconomicMessageEnvelope } from '../economic-message-protocol/types.ts';
import type { EcfCommunicationRestrictions } from './types.ts';

export function enforceCommunicationRestrictions(
  envelope: NexusEconomicMessageEnvelope,
  restrictions: EcfCommunicationRestrictions,
): { readonly ok: boolean; readonly reasonCodes: readonly string[] } {
  const reasons: string[] = [];
  if (restrictions.blockedParticipants.has(envelope.senderIdentityRef)) {
    reasons.push('SENDER_BLOCKED');
  }
  if (restrictions.blockedParticipants.has(envelope.recipientScopeRef)) {
    reasons.push('RECIPIENT_BLOCKED');
  }
  if (restrictions.restrictedCounterparties.has(envelope.senderIdentityRef)) {
    reasons.push('RESTRICTED_COUNTERPARTY');
  }
  if (
    restrictions.institutionOnly &&
    !envelope.senderIdentityRef.startsWith('identity:institution-')
  ) {
    reasons.push('INSTITUTION_ONLY_VIOLATION');
  }
  if (
    restrictions.approvedMerchants !== null &&
    envelope.messageType === 'PAYMENT_REQUEST' &&
    !restrictions.approvedMerchants.has(envelope.senderIdentityRef)
  ) {
    reasons.push('MERCHANT_NOT_ON_APPROVED_LIST');
  }
  if (
    restrictions.agentCapabilityRestricted &&
    envelope.senderIdentityRef.startsWith('identity:agent-')
  ) {
    reasons.push('AGENT_CAPABILITY_RESTRICTED');
  }
  if (
    restrictions.machineCommunicationRestricted &&
    (envelope.messageType === 'MACHINE_SERVICE_REQUEST' ||
      envelope.senderIdentityRef.startsWith('identity:machine-'))
  ) {
    reasons.push('MACHINE_COMMUNICATION_RESTRICTED');
  }
  return Object.freeze({ ok: reasons.length === 0, reasonCodes: reasons });
}