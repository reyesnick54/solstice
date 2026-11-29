import type { CorridorPerformanceAttribution } from './types.ts';
import { attributeRoutePerformance } from '../prism-route-optimizer/attribution.ts';
import type { RoutePerformanceAttribution } from '../prism-route-optimizer/types.ts';

export function recordCorridorPerformance(input: {
  readonly corridorId: string;
  readonly routeAttribution: RoutePerformanceAttribution;
  readonly prior: CorridorPerformanceAttribution | null;
}): CorridorPerformanceAttribution {
  const quotedFees = input.routeAttribution.quotedFeesMinor;
  const actualFees = input.routeAttribution.actualFeesMinor;
  const quotedMs = input.routeAttribution.estimatedSettlementMs;
  const actualMs = input.routeAttribution.actualSettlementMs;
  const reliability = input.routeAttribution.observedReliabilityBps;
  const count = (input.prior?.observationCount ?? 0) + 1;
  return Object.freeze({
    corridorId: input.corridorId,
    quotedTotalFeesMinor: quotedFees,
    actualTotalFeesMinor: actualFees,
    quotedDeliveryMs: quotedMs,
    actualDeliveryMs: actualMs,
    providerSettlementReliabilityBps: reliability,
    observationCount: count,
  });
}

export function buildRouteAttributionFromExecution(input: {
  readonly pathId: string;
  readonly quotedFeesMinor: bigint;
  readonly actualFeesMinor: bigint;
  readonly quotedSettlementMs: bigint;
  readonly actualSettlementMs: bigint;
  readonly expectedDestMinor: bigint;
  readonly deliveredDestMinor: bigint;
  readonly predictedReliabilityBps: number;
  readonly observedReliabilityBps: number;
}): RoutePerformanceAttribution {
  return attributeRoutePerformance({
    pathId: input.pathId,
    quotedFeesMinor: input.quotedFeesMinor,
    actualFeesMinor: input.actualFeesMinor,
    estimatedSettlementMs: input.quotedSettlementMs,
    actualSettlementMs: input.actualSettlementMs,
    expectedDestinationMinor: input.expectedDestMinor,
    deliveredDestinationMinor: input.deliveredDestMinor,
    predictedReliabilityBps: input.predictedReliabilityBps,
    observedReliabilityBps: input.observedReliabilityBps,
  });
}