/**
 * ATLAS Agent Passport integration — disclose capability facts only.
 */

export type AtlasAgentPassportView = {
  readonly agentId: string;
  readonly institutionId: string;
  readonly securityQualification: string;
  readonly permittedCapabilities: readonly string[];
  readonly credentialExpiresAt: string;
  readonly revoked: boolean;
  readonly mandateExpiresAt: string | null;
  readonly grantsExecutionAuthority: false;
  readonly grantsFinancialSigning: false;
};

export function mergeAgentPassportIntoSeiDisclosure(input: {
  readonly passport: AtlasAgentPassportView | null;
  readonly permittedCommunicationCapabilities: readonly string[];
}): readonly string[] {
  if (!input.passport || input.passport.revoked) {
    return Object.freeze([...input.permittedCommunicationCapabilities]);
  }
  if (input.passport.grantsExecutionAuthority !== false || input.passport.grantsFinancialSigning !== false) {
    throw new Error('AGENT_PASSPORT_MUST_NOT_GRANT_FINANCIAL_AUTHORITY');
  }
  const agentCaps = input.passport.permittedCapabilities.map((c) => `AGENT_DISCLOSURE:${c}`);
  return Object.freeze([...input.permittedCommunicationCapabilities, ...agentCaps]);
}

export function agentPassportIsNotFinancialMandate(passport: AtlasAgentPassportView): boolean {
  return passport.grantsExecutionAuthority === false && passport.grantsFinancialSigning === false;
}