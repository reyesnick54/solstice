export const SFF3_NEXUS_SOVEREIGN_INBOX_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-nexus-sovereign-inbox',
  parentCapabilityId: 'sunrey-sff3-nexus',
  family: 'NEXUS' as const,
  schemaVersion: 'sunrey.sff3.nexus.sovereign-inbox.v1',
  environment: 'simulation' as const,
  mayStorePlaintextCentrally: false,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayBypassKernel: false,
  mayGrantHeliosUnrestrictedInbox: false,
  forwardSecrecyNote:
    'Historical message transfer requires explicit device authorization; backups use user-managed keys and do not grant SunRey infrastructure plaintext access.',
});