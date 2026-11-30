export const SFF3_057_REFERENCE = 'SFF3-057' as const;

export const SFF3_ADVERSARIAL_SECURITY_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-sff3-adversarial-security-qualification',
  reference: SFF3_057_REFERENCE,
  environment: 'simulation' as const,
  productionActivated: false,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayFlipLiveFlags: false,
  replacesIndependentAudit: false,
});

export const SFF3_ADVERSARIAL_POSTURE = Object.freeze({
  unauthorizedFinancialExecutionMustReject: true,
  agentCannotExpandOwnAuthority: true,
  economicMessagingCannotBypassKernel: true,
  crossTenantAccessMustReject: true,
  llmOutputCannotBecomeExecutionAuthority: true,
});