export {
  PRISM_ROUTE_OPTIMIZER_CAPABILITY,
  PAYMENT_ROUTE_GRAPH_VERSION,
  ROUTE_OPTIMIZER_VERSION,
  QUOTE_CLASSIFICATIONS,
  ROUTE_OPTIMIZATION_PREFERENCES,
  FINALITY_CLASSIFICATIONS,
} from './taxonomy.ts';
export type { QuoteClassification, RouteOptimizationPreference, FinalityClassification } from './taxonomy.ts';

export type {
  PaymentRouteGraph,
  PaymentRouteNode,
  PaymentRouteEdge,
  PaymentRoutePath,
  RouteEligibilityContext,
  RouteRejectionRecord,
  RouteRecommendation,
  RouteOptimizationRequest,
  RouteOptimizationResult,
  RouteOptimizationWeights,
  RouteLiquidityReservationPort,
  RoutePerformanceAttribution,
  RouteFailoverInput,
  RouteFailoverResult,
  NormalizedObjectiveVector,
  RouteRiskAssessment,
} from './types.ts';

export { buildPaymentRouteGraph, createUsdSarSimulationGraph, usdSarEdge } from './graph.ts';
export { filterEligibleEdges, rejectEdge, estimateDestinationMinor, estimateTotalFees } from './eligibility.ts';
export {
  DEFAULT_ROUTE_OPTIMIZATION_WEIGHTS,
  OBJECTIVE_TERMS_DOC,
  scoreEdgeObjectives,
  weightsForPreference,
} from './objectives.ts';
export {
  optimizePaymentRoute,
  recommendationAuthorizationFingerprint,
} from './optimizer.ts';
export {
  createSimulationHeliosRoutePort,
  buildHeliosRouteAdvisories,
  type HeliosRouteIntelligencePort,
  type HeliosRouteAdvisory,
} from './helios.ts';
export { handleRouteFailover } from './failover.ts';
export { attributeRoutePerformance, compareAttributionToBaseline } from './attribution.ts';
export {
  createInMemoryRouteLiquidityReservationPort,
  type InMemoryLiquidityReservationRecord,
} from './liquidity-reservation.ts';
export {
  bindRouteRecommendationToEscpCapsule,
  liquidityReservationAmountForRoute,
  type EscpRouteCapsuleDraft,
} from './escp-bridge.ts';
export {
  sandboxOptimizePaymentRoute,
  type SandboxRouteOptimizeRequest,
  type SandboxRouteOptimizeResponse,
} from './sandbox.ts';
export { benchmarkAgainstBaseline, type RouteOptimizerBenchmark } from './benchmark.ts';