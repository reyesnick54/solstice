export const PRISM_UNIVERSAL_FINANCIAL_RAIL_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-prism-universal-financial-rail',
  schemaVersion: 'sunrey.sff3.prism.universal-rail.v1',
  environment: 'simulation' as const,
  productionActivated: false,
  mayPostLedger: false,
  mayIssueExecutionAuthority: false,
  mayActivateLiveProviders: false,
});

export * from './types.ts';
export * from './registry.ts';
export * from './adapter-port.ts';
export * from './finality-profiles.ts';
export * from './responses.ts';
export * from './asset-firewall.ts';
export * from './eligibility.ts';
export * from './events.ts';
export * from './metrics.ts';
export * from './reliability.ts';
export * from './simulated-adapter.ts';
export * from './orchestrator.ts';
export * from './auth.ts';