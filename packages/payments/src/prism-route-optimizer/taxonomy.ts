export const PRISM_ROUTE_OPTIMIZER_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-prism-route-optimizer',
  schemaVersion: 'sunrey.sff3.prism.route-optimizer.v1',
  environment: 'simulation' as const,
  productionActivated: false,
  mayPostLedger: false,
  mayIssueExecutionAuthority: false,
  mayActivateLiveProviders: false,
});

export const PAYMENT_ROUTE_GRAPH_VERSION = 'sff3-023/1' as const;
export const ROUTE_OPTIMIZER_VERSION = 'sff3-023/1' as const;

export const QUOTE_CLASSIFICATIONS = Object.freeze({
  EXECUTABLE: 'EXECUTABLE',
  INDICATIVE: 'INDICATIVE',
  EXPIRED: 'EXPIRED',
  UNAVAILABLE: 'UNAVAILABLE',
} as const);

export type QuoteClassification = (typeof QUOTE_CLASSIFICATIONS)[keyof typeof QUOTE_CLASSIFICATIONS];

export const ROUTE_OPTIMIZATION_PREFERENCES = Object.freeze({
  LOWEST_TOTAL_COST: 'LOWEST_TOTAL_COST',
  FASTEST_ELIGIBLE_SETTLEMENT: 'FASTEST_ELIGIBLE_SETTLEMENT',
  HIGHEST_SETTLEMENT_RELIABILITY: 'HIGHEST_SETTLEMENT_RELIABILITY',
  MAXIMUM_DESTINATION_AMOUNT: 'MAXIMUM_DESTINATION_AMOUNT',
  LOWEST_COUNTERPARTY_CONCENTRATION: 'LOWEST_COUNTERPARTY_CONCENTRATION',
  BALANCED: 'BALANCED',
} as const);

export type RouteOptimizationPreference =
  (typeof ROUTE_OPTIMIZATION_PREFERENCES)[keyof typeof ROUTE_OPTIMIZATION_PREFERENCES];

export const FINALITY_CLASSIFICATIONS = Object.freeze({
  PROVISIONAL: 'PROVISIONAL',
  IRREVERSIBLE: 'IRREVERSIBLE',
  UNKNOWN: 'UNKNOWN',
} as const);

export type FinalityClassification = (typeof FINALITY_CLASSIFICATIONS)[keyof typeof FINALITY_CLASSIFICATIONS];