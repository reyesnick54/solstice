export const SFF3_MASTER_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-sovereign-financial-fabric',
  schemaVersion: 'sunrey.sff3.v1',
  environment: 'simulation' as const,
  families: Object.freeze(['ATLAS', 'PRISM', 'NEXUS'] as const),
  mayDefineTechnologyFamilies: true,
  mayWireIntegrationPorts: true,
  mayCorrelateEconomicTransactions: true,
  mayMutateFinancialState: false,
  mayIssueExecutionAuthority: false,
  mayActivateProduction: false,
});