export const SFF3_056_REFERENCE = 'SFF3-056' as const;

export const CRYPTOGRAPHIC_ASSURANCE_SCHEMA_VERSION =
  'sunrey.sff3.cryptographic-assurance.v1' as const;

export const CRYPTOGRAPHIC_ASSURANCE_CAPABILITY_ID =
  'sunrey-sff3-cryptographic-assurance' as const;

export const CRYPTOGRAPHIC_ASSURANCE_POSTURE = Object.freeze({
  reference: SFF3_056_REFERENCE,
  environment: 'simulation' as const,
  productionActivated: false,
  claimsQuantumProof: false,
  claimsProductionHsm: false,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayGrantCustodyFromMessagingKey: false,
  plaintextFallbackPermitted: false,
  extendsCanonicalSecurityOwner: 'packages/security',
});