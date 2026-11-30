import type { UtcInstant } from '@solstice/domain';

import type { HeliosEconomicParticipantProfile } from './types.ts';

export type ParticipantGateResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly refusalCodes: readonly string[] };

export function validateHeliosEconomicParticipantProfile(
  profile: HeliosEconomicParticipantProfile,
  nowUtc: UtcInstant,
): ParticipantGateResult {
  const refusal: string[] = [];
  if (profile.revocationStatus !== 'ACTIVE') {
    refusal.push('PARTICIPANT_REVOKED');
  }
  if (profile.credentialExpiresAt <= nowUtc) {
    refusal.push('PARTICIPANT_CREDENTIAL_EXPIRED');
  }
  if (profile.permittedServiceCategories.length === 0) {
    refusal.push('NO_PERMITTED_SERVICE_CATEGORIES');
  }
  if (profile.authorizedNegotiationCapabilities.length === 0) {
    refusal.push('NO_NEGOTIATION_CAPABILITIES');
  }
  if (refusal.length > 0) {
    return Object.freeze({ ok: false, refusalCodes: Object.freeze(refusal) });
  }
  return Object.freeze({ ok: true });
}

export function mayProcessNexusMessage(
  profile: HeliosEconomicParticipantProfile,
  messageRecipientRef: string,
  explicitlyDelegated: boolean,
): boolean {
  if (profile.revocationStatus !== 'ACTIVE') {
    return false;
  }
  const isParticipant =
    profile.agentIdentityRef === messageRecipientRef ||
    profile.communicationIdentityRef === messageRecipientRef;
  return isParticipant || explicitlyDelegated;
}