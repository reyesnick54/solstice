import { recommendationAuthorizationFingerprint, optimizePaymentRoute } from './optimizer.ts';
import type { HeliosRouteIntelligencePort } from './helios.ts';
import type { RouteFailoverInput, RouteFailoverResult } from './types.ts';

export function handleRouteFailover(
  input: RouteFailoverInput,
  helios: HeliosRouteIntelligencePort,
): RouteFailoverResult {
  if (input.context.externalExecutionStateUnknown) {
    return Object.freeze({
      outcome: 'DEFER',
      reason: 'external_execution_state_unknown',
    });
  }

  const remainingEdges = input.graph.edges.filter((edge) => edge.edgeId !== input.unavailablePathId);
  const graph = Object.freeze({ ...input.graph, edges: Object.freeze(remainingEdges) });

  const result = optimizePaymentRoute(
    {
      graph,
      sourceAmount: input.sourceAmount,
      destinationCurrency: input.destinationCurrency,
      context: input.context,
      preference: input.preference,
    },
    helios,
  );

  if (!result.recommendation) {
    return Object.freeze({
      outcome: 'BLOCKED',
      reason: 'no_eligible_failover_route',
    });
  }

  const newFingerprint = recommendationAuthorizationFingerprint(result.recommendation);
  const reauthorizationRequired = newFingerprint !== input.authorizationFingerprint;

  return Object.freeze({
    outcome: 'REQUOTE',
    recommendation: result.recommendation,
    reauthorizationRequired,
    reason: reauthorizationRequired
      ? 'material_terms_changed_requires_reauthorization'
      : 'failover_within_authorized_terms',
  });
}