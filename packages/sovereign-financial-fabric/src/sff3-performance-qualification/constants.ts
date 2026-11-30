export const SFF3_059_REFERENCE = 'SFF3-059' as const;

export const SFF3_PERFORMANCE_QUALIFICATION_CAPABILITY_ID = 'sunrey-sff3-performance-security-qualification' as const;

/** NEXUS engineering targets (simulation); not contractual SLAs. */
export const NEXUS_DELIVERY_TARGETS = Object.freeze({
  sameRegionP95Ms: 500,
  interRegionalP95Ms: 2_000,
  redundancyDomains: 3,
  progressiveConcurrentClients: 10_000,
  relayLossContinuedOperation: true,
});

export const RELEASE_BLOCKING_CATEGORIES = Object.freeze([
  'financial_conservation',
  'authorization_bypass',
  'critical_security_vulnerability',
  'duplicate_financial_execution',
  'custody_reconciliation',
  'material_persistence',
  'unauthorized_monetary_issuance',
  'uncontrolled_data_disclosure',
] as const);