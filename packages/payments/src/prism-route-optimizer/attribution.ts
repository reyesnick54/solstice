import type { RoutePerformanceAttribution } from './types.ts';

export function attributeRoutePerformance(input: {
  readonly pathId: string;
  readonly quotedFeesMinor: bigint;
  readonly actualFeesMinor: bigint;
  readonly estimatedSettlementMs: bigint;
  readonly actualSettlementMs: bigint;
  readonly expectedDestinationMinor: bigint;
  readonly deliveredDestinationMinor: bigint;
  readonly predictedReliabilityBps: number;
  readonly observedReliabilityBps: number;
}): RoutePerformanceAttribution {
  return Object.freeze({
    pathId: input.pathId,
    quotedFeesMinor: input.quotedFeesMinor,
    actualFeesMinor: input.actualFeesMinor,
    estimatedSettlementMs: input.estimatedSettlementMs,
    actualSettlementMs: input.actualSettlementMs,
    expectedDestinationMinor: input.expectedDestinationMinor,
    deliveredDestinationMinor: input.deliveredDestinationMinor,
    predictedReliabilityBps: input.predictedReliabilityBps,
    observedReliabilityBps: input.observedReliabilityBps,
    feeDeltaMinor: input.actualFeesMinor - input.quotedFeesMinor,
    latencyDeltaMs: input.actualSettlementMs - input.estimatedSettlementMs,
    destinationDeltaMinor: input.deliveredDestinationMinor - input.expectedDestinationMinor,
    reliabilityDeltaBps: input.observedReliabilityBps - input.predictedReliabilityBps,
  });
}

export type RouteAttributionBaseline = {
  readonly medianFeeDeltaMinor: bigint;
  readonly medianLatencyDeltaMs: bigint;
  readonly medianDestinationDeltaMinor: bigint;
};

export function compareAttributionToBaseline(
  rows: readonly RoutePerformanceAttribution[],
): RouteAttributionBaseline {
  const median = (values: bigint[]): bigint => {
    if (values.length === 0) {
      return 0n;
    }
    const sorted = [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return sorted[Math.floor(sorted.length / 2)]!;
  };
  return Object.freeze({
    medianFeeDeltaMinor: median(rows.map((r) => r.feeDeltaMinor)),
    medianLatencyDeltaMs: median(rows.map((r) => r.latencyDeltaMs)),
    medianDestinationDeltaMinor: median(rows.map((r) => r.destinationDeltaMinor)),
  });
}