import { createSimulationHeliosRoutePort, buildHeliosRouteAdvisories } from '../prism-route-optimizer/helios.ts';
import type { RouteOptimizationResult } from '../prism-route-optimizer/types.ts';

export type AtlasTreasuryAdvisory = {
  readonly advisoryId: string;
  readonly recommendation: string;
  readonly grantsExecutionAuthority: false;
  readonly simulationOnly: true;
};

export function atlasAdvisoryFromRouteResult(result: RouteOptimizationResult): AtlasTreasuryAdvisory {
  const recommendation = result.recommendation;
  if (!recommendation) {
    return Object.freeze({
      advisoryId: 'atlas-none',
      recommendation: 'no_eligible_route',
      grantsExecutionAuthority: false,
      simulationOnly: true,
    });
  }
  const helios = createSimulationHeliosRoutePort();
  const feeMap = new Map<string, bigint>();
  for (const edge of recommendation.recommendedPath.edges) {
    feeMap.set(edge.edgeId, edge.fees.fixedFee.minorUnits);
  }
  const advisories = buildHeliosRouteAdvisories({
    edges: recommendation.recommendedPath.edges,
    helios,
    sourceFeeByEdge: feeMap,
  });
  const primary = advisories[0]?.message ?? 'no_advisory';
  return Object.freeze({
    advisoryId: advisories[0]?.advisoryId ?? 'atlas-none',
    recommendation: primary,
    grantsExecutionAuthority: false,
    simulationOnly: true,
  });
}