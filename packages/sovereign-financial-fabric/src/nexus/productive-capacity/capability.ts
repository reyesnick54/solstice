export const NEXUS_PRODUCTIVE_CAPACITY_REFERENCE = 'SFF3-046' as const;

export const NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY = Object.freeze({
  reference: NEXUS_PRODUCTIVE_CAPACITY_REFERENCE,
  capabilityId: 'sunrey-nexus-productive-capacity-protocol',
  schemaVersion: 'sunrey.sff3.nexus.productive-capacity.v1',
  family: 'NEXUS' as const,
  environment: 'simulation' as const,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayMintMoonRey: false,
  maySetMoonReyPrice: false,
  mayAlterMonetarySupply: false,
  mayBypassKernel: false,
  financialReservationsSeparate: true,
});