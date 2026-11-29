import type { PaymentRouteEdge } from './types.ts';

export type HeliosRouteIntelligencePort = {
  readonly predictSettlementLatencyMs: (input: {
    readonly providerId: string;
    readonly corridorId: string;
    readonly quotedMs: bigint;
  }) => bigint;
  readonly analyzeProviderReliability: (input: {
    readonly providerId: string;
    readonly corridorId: string;
    readonly baselineBps: number;
  }) => number;
  readonly expectedLiquidityAvailability: (input: {
    readonly providerId: string;
    readonly currency: string;
    readonly reportedCapacityMinor: bigint;
  }) => bigint;
  readonly corridorPerformanceScoreBps: (input: {
    readonly corridorId: string;
    readonly providerId: string;
  }) => number;
  readonly detectCostAnomaly: (input: {
    readonly providerId: string;
    readonly feeMinor: bigint;
    readonly peerMedianMinor: bigint;
  }) => readonly string[];
};

export type HeliosRouteAdvisory = {
  readonly advisoryId: string;
  readonly kind:
    | 'SETTLEMENT_LATENCY'
    | 'PROVIDER_RELIABILITY'
    | 'LIQUIDITY'
    | 'CORRIDOR_PERFORMANCE'
    | 'COST_ANOMALY';
  readonly providerId: string;
  readonly message: string;
  readonly mayOverrideEligibility: false;
  readonly evidenceRef: string;
};

export function createSimulationHeliosRoutePort(): HeliosRouteIntelligencePort {
  return Object.freeze({
    predictSettlementLatencyMs: (input) => {
      const uplift = input.providerId.includes('REMITTANCE') ? -300_000n : 600_000n;
      return input.quotedMs + uplift;
    },
    analyzeProviderReliability: (input) => {
      const drift = input.providerId.includes('OFFLINE') ? -2_000 : 150;
      return Math.min(10_000, Math.max(0, input.baselineBps + drift));
    },
    expectedLiquidityAvailability: (input) => {
      if (input.providerId.includes('THIN')) {
        return input.reportedCapacityMinor / 2n;
      }
      return (input.reportedCapacityMinor * 95n) / 100n;
    },
    corridorPerformanceScoreBps: (input) => {
      if (input.corridorId === 'US-SA-USD-SAR' && input.providerId.includes('PRISM')) {
        return 8_900;
      }
      return 8_000;
    },
    detectCostAnomaly: (input) => {
      if (input.peerMedianMinor === 0n) {
        return Object.freeze([]);
      }
      if (input.feeMinor * 3n < input.peerMedianMinor) {
        return Object.freeze(['fee_below_peer_median_suspect_stale_or_mispriced']);
      }
      if (input.feeMinor > input.peerMedianMinor * 2n) {
        return Object.freeze(['fee_above_peer_median']);
      }
      return Object.freeze([]);
    },
  });
}

export function buildHeliosRouteAdvisories(input: {
  readonly edges: readonly PaymentRouteEdge[];
  readonly helios: HeliosRouteIntelligencePort;
  readonly sourceFeeByEdge: ReadonlyMap<string, bigint>;
}): readonly HeliosRouteAdvisory[] {
  const fees = [...input.sourceFeeByEdge.values()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const median = fees.length === 0 ? 0n : fees[Math.floor(fees.length / 2)]!;
  const out: HeliosRouteAdvisory[] = [];
  for (const edge of input.edges) {
    const fee = input.sourceFeeByEdge.get(edge.edgeId) ?? 0n;
    const predictedMs = input.helios.predictSettlementLatencyMs({
      providerId: edge.providerId,
      corridorId: edge.corridorId,
      quotedMs: edge.estimatedSettlementMs,
    });
    out.push(
      Object.freeze({
        advisoryId: `helios:latency:${edge.edgeId}`,
        kind: 'SETTLEMENT_LATENCY',
        providerId: edge.providerId,
        message: `Predicted settlement ${predictedMs}ms (quoted ${edge.estimatedSettlementMs}ms); advisory only`,
        mayOverrideEligibility: false,
        evidenceRef: `helios_ev_latency_${edge.edgeId}`,
      }),
    );
    const reliability = input.helios.analyzeProviderReliability({
      providerId: edge.providerId,
      corridorId: edge.corridorId,
      baselineBps: edge.operationalReliabilityBps,
    });
    out.push(
      Object.freeze({
        advisoryId: `helios:reliability:${edge.edgeId}`,
        kind: 'PROVIDER_RELIABILITY',
        providerId: edge.providerId,
        message: `Helios reliability estimate ${reliability} bps; does not alter eligibility`,
        mayOverrideEligibility: false,
        evidenceRef: `helios_ev_rel_${edge.edgeId}`,
      }),
    );
    const liq = input.helios.expectedLiquidityAvailability({
      providerId: edge.providerId,
      currency: edge.destinationCurrency,
      reportedCapacityMinor: edge.liquidityCapacity.minorUnits,
    });
    out.push(
      Object.freeze({
        advisoryId: `helios:liquidity:${edge.edgeId}`,
        kind: 'LIQUIDITY',
        providerId: edge.providerId,
        message: `Expected available liquidity ${liq} minor units (reported ${edge.liquidityCapacity.minorUnits})`,
        mayOverrideEligibility: false,
        evidenceRef: `helios_ev_liq_${edge.edgeId}`,
      }),
    );
    const corridor = input.helios.corridorPerformanceScoreBps({
      corridorId: edge.corridorId,
      providerId: edge.providerId,
    });
    out.push(
      Object.freeze({
        advisoryId: `helios:corridor:${edge.edgeId}`,
        kind: 'CORRIDOR_PERFORMANCE',
        providerId: edge.providerId,
        message: `Corridor performance score ${corridor} bps (research signal)`,
        mayOverrideEligibility: false,
        evidenceRef: `helios_ev_corridor_${edge.edgeId}`,
      }),
    );
    for (const flag of input.helios.detectCostAnomaly({
      providerId: edge.providerId,
      feeMinor: fee,
      peerMedianMinor: median,
    })) {
      out.push(
        Object.freeze({
          advisoryId: `helios:cost:${edge.edgeId}:${flag}`,
          kind: 'COST_ANOMALY',
          providerId: edge.providerId,
          message: flag,
          mayOverrideEligibility: false,
          evidenceRef: `helios_ev_cost_${edge.edgeId}`,
        }),
      );
    }
  }
  return Object.freeze(out);
}