import type { AgentFinancialIdentity, AgentPassportDisclosure, InstitutionalAgentFinancialMandate } from './types.ts';

/**
 * Agent Passport — disclose only institution-approved credential and capability facts.
 * Never exposes communication secrets, financial signing material, or Execution Authority.
 */
export function buildAgentPassportDisclosure(input: {
  readonly identity: AgentFinancialIdentity;
  readonly mandate: InstitutionalAgentFinancialMandate | null;
  readonly requestingInstitutionId: string;
}): AgentPassportDisclosure | null {
  if (input.identity.institutionId !== input.requestingInstitutionId) {
    return null;
  }
  return Object.freeze({
    agentId: input.identity.agentId,
    institutionId: input.identity.institutionId,
    securityQualification: input.identity.securityQualification,
    permittedCapabilities: Object.freeze([...input.identity.permittedCapabilities]),
    credentialExpiresAt: input.identity.credentialExpiresAt,
    revoked: input.identity.revoked,
    mandateExpiresAt: input.mandate?.expiresAt ?? null,
    grantsExecutionAuthority: false,
    grantsFinancialSigning: false,
  });
}

export function passportNeverExposesSecrets(disclosure: AgentPassportDisclosure): boolean {
  const forbidden = disclosure as unknown as Record<string, unknown>;
  return (
    !('communicationKeyIds' in forbidden) &&
    !('signatureHex' in forbidden) &&
    disclosure.grantsExecutionAuthority === false &&
    disclosure.grantsFinancialSigning === false
  );
}