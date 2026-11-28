import type {
  FundingAlternative,
  HardTreasuryConstraints,
  OptimizationWeights,
  SettlementRouteQuote,
} from './types.ts';
import { ROUTE_PRICE_CLASSIFICATIONS } from './taxonomy.ts';

const DEFAULT_WEIGHTS: OptimizationWeights = Object.freeze({
  transactionFees: 0.25,
  fxCosts: 0.2,
  settlementLatency: 0.1,
  idleLiquidity: 0.1,
  fundingShortfallRisk: 0.2,
  counterpartyConcentration: 0.1,
  operationalRisk: 0.05,
});

function scoreRoute(route: SettlementRouteQuote, weights: OptimizationWeights, transferMinor: bigint): number {
  const feeScore = Number(route.feeMinor);
  const fxScore = route.fxSpreadBps * 100;
  const latencyScore = Number(route.settlementLatencyMs / (60n * 1000n));
  const shortfallPenalty = route.priceClassification === ROUTE_PRICE_CLASSIFICATIONS.UNAVAILABLE ? 1_000_000 : 0;
  const opRisk =
    route.priceClassification === ROUTE_PRICE_CLASSIFICATIONS.INDICATIVE
      ? 2_500
      : route.maxTransferMinor !== null && transferMinor > route.maxTransferMinor
        ? 50_000
        : 0;
  return (
    feeScore * weights.transactionFees +
    fxScore * weights.fxCosts +
    latencyScore * weights.settlementLatency +
    shortfallPenalty * weights.fundingShortfallRisk +
    opRisk * weights.operationalRisk
  );
}

export function evaluateFundingAlternatives(input: {
  readonly routes: readonly SettlementRouteQuote[];
  readonly transferMinor: bigint;
  readonly shortfallMinor: bigint;
  readonly constraints: HardTreasuryConstraints;
  readonly destinationCurrency: string;
  readonly weights?: OptimizationWeights;
}): readonly FundingAlternative[] {
  const weights = input.weights ?? DEFAULT_WEIGHTS;
  const reserve = input.constraints.minReservesByCurrency[input.destinationCurrency] ?? 0n;
  const permitted = new Set(input.constraints.permittedRails);

  return Object.freeze(
    input.routes.map((route) => {
      const verified = input.constraints.verifiedAvailableByCurrency[route.sourceCurrency] ?? 0n;
      const infeasibility: string[] = [];
      if (!input.constraints.authorizedCurrencies.includes(route.destinationCurrency)) {
        infeasibility.push('destination_currency_not_authorized');
      }
      if (!permitted.has(route.rail)) {
        infeasibility.push('rail_not_permitted');
      }
      if (route.priceClassification === ROUTE_PRICE_CLASSIFICATIONS.UNAVAILABLE) {
        infeasibility.push('pricing_unavailable');
      }
      if (verified < input.transferMinor) {
        infeasibility.push('verified_available_insufficient');
      }
      if (route.maxTransferMinor !== null && input.transferMinor > route.maxTransferMinor) {
        infeasibility.push('route_limit_exceeded');
      }

      const benefit = input.shortfallMinor > 0n ? input.shortfallMinor : 0n;
      const cost = route.feeMinor + (input.transferMinor * BigInt(route.fxSpreadBps)) / 10_000n;
      const score = scoreRoute(route, weights, input.transferMinor);

      return Object.freeze({
        alternativeId: `${route.routeId}:${input.destinationCurrency}`,
        narrative: `Fund ${input.destinationCurrency} via ${route.providerId}/${route.rail} (score=${Math.round(score)})`,
        route,
        estimatedBenefitMinor: benefit,
        estimatedCostMinor: cost,
        risks: Object.freeze(
          route.priceClassification === ROUTE_PRICE_CLASSIFICATIONS.INDICATIVE
            ? ['indicative_pricing', 'settlement_latency']
            : route.priceClassification === ROUTE_PRICE_CLASSIFICATIONS.UNAVAILABLE
              ? ['pricing_unavailable']
              : reserve > 0n
                ? ['reserve_policy_applies']
                : [],
        ),
        feasible: infeasibility.length === 0,
        infeasibilityReasons: Object.freeze([...infeasibility]),
      });
    }),
  );
}

export function selectBestFeasibleAlternative(alternatives: readonly FundingAlternative[]): FundingAlternative | null {
  const feasible = alternatives.filter((row) => row.feasible);
  if (feasible.length === 0) return null;
  return Object.freeze(
    feasible.reduce((best, row) => {
      const bestCost = best.estimatedCostMinor;
      const rowCost = row.estimatedCostMinor;
      if (rowCost < bestCost) return row;
      if (rowCost === bestCost && row.route.settlementLatencyMs < best.route.settlementLatencyMs) return row;
      return best;
    }),
  );
}