import type { EmpDecryptedPayload, NexusEconomicMessageEnvelope } from '../economic-message-protocol/types.ts';
import type { EcfIdentityContext } from './types.ts';

export function detectImpersonationSignals(input: {
  readonly envelope: NexusEconomicMessageEnvelope;
  readonly identity: EcfIdentityContext;
  readonly decryptedPayload: EmpDecryptedPayload | null;
}): { readonly ok: boolean; readonly reasonCodes: readonly string[] } {
  const reasons: string[] = [];
  if (input.identity.senderCredentialRevoked) {
    reasons.push('REVOKED_COMMUNICATION_CREDENTIAL');
  }
  if (!input.identity.senderDeviceEnrolled) {
    reasons.push('UNAUTHORIZED_DEVICE_ENROLLMENT');
  }
  if (!input.identity.recipientBindingValid) {
    reasons.push('RECIPIENT_ADDRESS_SUBSTITUTION');
  }
  if (!input.identity.senderCredentialVerified) {
    reasons.push('FORGED_OR_UNVERIFIED_SENDER');
  }
  if (
    input.identity.institutionalClassification === 'BANK' &&
    !input.envelope.senderIdentityRef.startsWith('identity:institution-')
  ) {
    reasons.push('FORGED_INSTITUTIONAL_IDENTITY');
  }
  if (input.decryptedPayload !== null && 'requestingPartyRef' in input.decryptedPayload) {
    const req = input.decryptedPayload as { requestingPartyRef?: string };
    if (req.requestingPartyRef && req.requestingPartyRef !== input.envelope.senderIdentityRef) {
      reasons.push('MISREPRESENTED_MERCHANT_IDENTITY');
    }
  }
  if (
    input.envelope.controllingPrincipalRef !== null &&
    input.envelope.messageType === 'MACHINE_SERVICE_REQUEST' &&
    !input.envelope.senderIdentityRef.startsWith('identity:agent-')
  ) {
    reasons.push('MISREPRESENTED_AI_AGENT');
  }
  return Object.freeze({ ok: reasons.length === 0, reasonCodes: reasons });
}