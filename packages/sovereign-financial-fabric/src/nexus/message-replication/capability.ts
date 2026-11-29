export const NEXUS_MESSAGE_REPLICATION_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-nexus-message-replication',
  chunk: 'SFF3-038' as const,
  family: 'NEXUS' as const,
  schemaVersion: 'sunrey.sff3.nexus.message-replication.v1',
  environment: 'simulation' as const,
  defaultReplicaTarget: 3,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayDecryptPayloads: false,
  mayMintCompensation: false,
  mayDependOnChainForOrdinaryMessaging: false,
});

export const NEXUS_MESSAGE_REPLICATION_REFERENCE = 'SFF3-038' as const;