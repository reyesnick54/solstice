export const NEXUS_SEI_PROTOCOL_VERSION = 'sunrey.nexus.sei.v1' as const;

export const NEXUS_SEI_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-nexus-sovereign-economic-identity',
  family: 'NEXUS' as const,
  schemaVersion: NEXUS_SEI_PROTOCOL_VERSION,
  environment: 'simulation' as const,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayBypassKernel: false,
  mayAuthorizeFinancialExecution: false,
  mayPublishPrivateIdentityRegistry: false,
});