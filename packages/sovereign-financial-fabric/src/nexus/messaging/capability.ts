export const NEXUS_SFF3_036_REFERENCE = 'SFF3-036' as const;

export const NEXUS_E2E_MESSAGING_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-sff3-nexus-e2e-encryption',
  schemaVersion: 'sunrey.nexus.messaging.v1',
  reference: NEXUS_SFF3_036_REFERENCE,
  family: 'NEXUS' as const,
  environment: 'simulation' as const,
  protocolProfile: 'SUNREY_NEXUS_MLS_SIMULATION_V1',
  claimsRfc9420Interoperability: false,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayDecryptAtRelay: false,
  mayForwardPlaintextToExternalAi: false,
  plaintextFallbackPermitted: false,
  extendsOwners: Object.freeze([
    'packages/sovereign-financial-fabric/src/nexus',
    'packages/security',
    'packages/identity',
    'packages/sunrey-agent',
  ]),
});

export const NEXUS_MESSAGING_KEY_PURPOSE = 'NEXUS_MESSAGING_DEVICE' as const;
export const NEXUS_FINANCIAL_KEY_PURPOSES = Object.freeze([
  'WALLET_SIGNING',
  'EXECUTION_AUTHORITY_HMAC',
  'DATA_ENCRYPTION',
] as const);