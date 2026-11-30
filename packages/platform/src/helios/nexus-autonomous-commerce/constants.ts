import { ENVIRONMENT } from '@solstice/config';

export const SFF3_NEXUS_052_REFERENCE = 'SFF3-052' as const;

export const HELIOS_NEXUS_AUTONOMOUS_COMMERCE_CAPABILITY_ID =
  'sunrey-helios-nexus-autonomous-commerce' as const;

export const HELIOS_NEXUS_COMMERCE_POSTURE = Object.freeze({
  environment: ENVIRONMENT,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayMintNativeAssets: false,
  mayBindContractsWithoutPrincipalApproval: false,
  mayDisclosePrivateBudgetAutomatically: false,
  mayProcessNexusPlaintextWithoutGrant: false,
  liveFinancialExecutionEnabled: false,
});

export const ENTERPRISE_GPU_PROCUREMENT_BUDGET_MINOR = 1_000_00n;

export const COMMERCE_TASK_LIFECYCLE_STATES = [
  'CREATED',
  'DISCOVERY_PENDING',
  'NEGOTIATING',
  'PROPOSAL_READY',
  'AUTHORIZATION_PENDING',
  'APPROVED',
  'RESOURCE_RESERVED',
  'DELIVERY_PENDING',
  'SETTLEMENT_PENDING',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
  'EXCEPTION',
] as const;

export const DISCOVERABLE_SERVICE_CATEGORIES = [
  'MERCHANT_OFFER',
  'ENTERPRISE_SERVICE',
  'PRODUCTIVE_CAPACITY',
  'AI_SERVICE',
  'COMPUTE_RESOURCE',
  'DATA_SERVICE',
  'MANUFACTURING',
  'OTHER_COMMERCIAL',
] as const;