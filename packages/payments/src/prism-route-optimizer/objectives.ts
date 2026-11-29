import { ROUTE_OPTIMIZATION_PREFERENCES, type RouteOptimizationPreference } from './taxonomy.ts';
import { QUOTE_CLASSIFICATIONS } from './taxonomy.ts';
import type { NormalizedObjectiveVector, PaymentRouteEdge, RouteOptimizationWeights } from './types.ts';

export const DEFAULT_ROUTE_OPTIMIZATION_WEIGHTS: RouteOptimizationWeights = Object.freeze({
  totalCost: 0.25,
  fxCost: 0.15,
  settlementLatency: 0.15,
  liquidityConsumption: 0.1,
  counterpartyExposure: 0.15,
  settlementUncertainty: 0.1,
  operationalFailure: 0.1,
});

export const OBJECTIVE_TERMS_DOC = Object.freeze({
  totalCostNorm: 'Fixed plus variable provider fees on source currency, normalized against the eligible path maximum.',
  fxCostNorm: 'FX spread bps applied to source notional, normalized 0–1 against 500 bps cap.',
  settlementLatencyNorm: 'Estimated settlement duration in hours, normalized against 72h cap.',
  liquidityConsumptionNorm: 'Destination amount divided by edge liquidity capacity (0 when unlimited).',
  counterpartyExposureNorm: 'Counterparty risk bps normalized against 10_000 bps.',
  settlementUncertaintyNorm: 'Penalty when quote is indicative or finality unknown; executable quotes score 0.',
  operationalFailureNorm: '10_000 minus operational reliability bps, normalized.',
});

const PREFERENCE_WEIGHTS: Record<RouteOptimizationPreference, RouteOptimizationWeights> = {
  [ROUTE_OPTIMIZATION_PREFERENCES.LOWEST_TOTAL_COST]: Object.freeze({
    totalCost: 0.55,
    fxCost: 0.2,
    settlementLatency: 0.05,
    liquidityConsumption: 0.05,
    counterpartyExposure: 0.05,
    settlementUncertainty: 0.05,
    operationalFailure: 0.05,
  }),
  [ROUTE_OPTIMIZATION_PREFERENCES.FASTEST_ELIGIBLE_SETTLEMENT]: Object.freeze({
    totalCost: 0.1,
    fxCost: 0.05,
    settlementLatency: 0.55,
    liquidityConsumption: 0.05,
    counterpartyExposure: 0.1,
    settlementUncertainty: 0.1,
    operationalFailure: 0.05,
  }),
  [ROUTE_OPTIMIZATION_PREFERENCES.HIGHEST_SETTLEMENT_RELIABILITY]: Object.freeze({
    totalCost: 0.1,
    fxCost: 0.05,
    settlementLatency: 0.1,
    liquidityConsumption: 0.05,
    counterpartyExposure: 0.1,
    settlementUncertainty: 0.1,
    operationalFailure: 0.5,
  }),
  [ROUTE_OPTIMIZATION_PREFERENCES.MAXIMUM_DESTINATION_AMOUNT]: Object.freeze({
    totalCost: 0.35,
    fxCost: 0.35,
    settlementLatency: 0.05,
    liquidityConsumption: 0.05,
    counterpartyExposure: 0.05,
    settlementUncertainty: 0.05,
    operationalFailure: 0.1,
  }),
  [ROUTE_OPTIMIZATION_PREFERENCES.LOWEST_COUNTERPARTY_CONCENTRATION]: Object.freeze({
    totalCost: 0.15,
    fxCost: 0.1,
    settlementLatency: 0.1,
    liquidityConsumption: 0.1,
    counterpartyExposure: 0.45,
    settlementUncertainty: 0.05,
    operationalFailure: 0.05,
  }),
  [ROUTE_OPTIMIZATION_PREFERENCES.BALANCED]: DEFAULT_ROUTE_OPTIMIZATION_WEIGHTS,
};

export function weightsForPreference(
  preference: RouteOptimizationPreference,
  override?: RouteOptimizationWeights,
): RouteOptimizationWeights {
  if (override) {
    return override;
  }
  return PREFERENCE_WEIGHTS[preference];
}

export function scoreEdgeObjectives(input: {
  readonly edge: PaymentRouteEdge;
  readonly sourceMinor: bigint;
  readonly totalFeeMinor: bigint;
  readonly destinationMinor: bigint;
  readonly maxFeeMinor: bigint;
  readonly weights: RouteOptimizationWeights;
}): NormalizedObjectiveVector {
  const feeNorm =
    input.maxFeeMinor === 0n ? 0 : Number(input.totalFeeMinor) / Number(input.maxFeeMinor);
  const fxNorm = Math.min(1, input.edge.fees.fxSpreadBps / 500);
  const hours = Number(input.edge.estimatedSettlementMs) / 3_600_000;
  const latencyNorm = Math.min(1, hours / 72);
  const liquidity =
    input.edge.liquidityCapacity.minorUnits === 0n
      ? 1
      : Number(input.destinationMinor) / Number(input.edge.liquidityCapacity.minorUnits);
  const liquidityNorm = Math.min(1, liquidity);
  const counterpartyNorm = input.edge.counterpartyRiskBps / 10_000;
  const uncertainty =
    input.edge.quoteClassification === QUOTE_CLASSIFICATIONS.INDICATIVE
      ? 0.6
      : input.edge.quoteClassification === QUOTE_CLASSIFICATIONS.EXECUTABLE
        ? 0
        : 1;
  const operationalNorm = (10_000 - input.edge.operationalReliabilityBps) / 10_000;

  const composite =
    feeNorm * input.weights.totalCost +
    fxNorm * input.weights.fxCost +
    latencyNorm * input.weights.settlementLatency +
    liquidityNorm * input.weights.liquidityConsumption +
    counterpartyNorm * input.weights.counterpartyExposure +
    uncertainty * input.weights.settlementUncertainty +
    operationalNorm * input.weights.operationalFailure;

  return Object.freeze({
    totalCostNorm: feeNorm,
    fxCostNorm: fxNorm,
    settlementLatencyNorm: latencyNorm,
    liquidityConsumptionNorm: liquidityNorm,
    counterpartyExposureNorm: counterpartyNorm,
    settlementUncertaintyNorm: uncertainty,
    operationalFailureNorm: operationalNorm,
    compositeScore: composite,
  });
}