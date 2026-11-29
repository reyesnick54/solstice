import { ROUTE_OPTIMIZATION_PREFERENCES, type RouteOptimizationPreference } from './taxonomy.ts';
import { QUOTE_CLASSIFICATIONS } from './taxonomy.ts';
import type { NormalizedObjectiveVector, PaymentRouteEdge, RouteOptimizationWeights } from './types.ts';

const PPM = 1_000_000n;

function weights(
  totalCostPpm: bigint,
  fxCostPpm: bigint,
  settlementLatencyPpm: bigint,
  liquidityConsumptionPpm: bigint,
  counterpartyExposurePpm: bigint,
  settlementUncertaintyPpm: bigint,
  operationalFailurePpm: bigint,
): RouteOptimizationWeights {
  return Object.freeze({
    totalCostPpm,
    fxCostPpm,
    settlementLatencyPpm,
    liquidityConsumptionPpm,
    counterpartyExposurePpm,
    settlementUncertaintyPpm,
    operationalFailurePpm,
  });
}

export const DEFAULT_ROUTE_OPTIMIZATION_WEIGHTS: RouteOptimizationWeights = weights(
  250_000n,
  150_000n,
  150_000n,
  100_000n,
  150_000n,
  100_000n,
  100_000n,
);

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
  [ROUTE_OPTIMIZATION_PREFERENCES.LOWEST_TOTAL_COST]: weights(
    550_000n,
    200_000n,
    50_000n,
    50_000n,
    50_000n,
    50_000n,
    50_000n,
  ),
  [ROUTE_OPTIMIZATION_PREFERENCES.FASTEST_ELIGIBLE_SETTLEMENT]: weights(
    100_000n,
    50_000n,
    550_000n,
    50_000n,
    100_000n,
    100_000n,
    50_000n,
  ),
  [ROUTE_OPTIMIZATION_PREFERENCES.HIGHEST_SETTLEMENT_RELIABILITY]: weights(
    100_000n,
    50_000n,
    100_000n,
    50_000n,
    100_000n,
    100_000n,
    500_000n,
  ),
  [ROUTE_OPTIMIZATION_PREFERENCES.MAXIMUM_DESTINATION_AMOUNT]: weights(
    350_000n,
    350_000n,
    50_000n,
    50_000n,
    50_000n,
    50_000n,
    100_000n,
  ),
  [ROUTE_OPTIMIZATION_PREFERENCES.LOWEST_COUNTERPARTY_CONCENTRATION]: weights(
    150_000n,
    100_000n,
    100_000n,
    100_000n,
    450_000n,
    50_000n,
    50_000n,
  ),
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

function normToPpm(value: number): bigint {
  const scaled = Math.trunc(value * Number(PPM));
  if (scaled < 0) {
    return 0n;
  }
  if (scaled > Number(PPM)) {
    return PPM;
  }
  return BigInt(scaled);
}

function weightedCompositePpm(
  norms: {
    readonly feeNorm: number;
    readonly fxNorm: number;
    readonly latencyNorm: number;
    readonly liquidityNorm: number;
    readonly counterpartyNorm: number;
    readonly uncertainty: number;
    readonly operationalNorm: number;
  },
  w: RouteOptimizationWeights,
): bigint {
  return (
    (normToPpm(norms.feeNorm) * w.totalCostPpm) / PPM +
    (normToPpm(norms.fxNorm) * w.fxCostPpm) / PPM +
    (normToPpm(norms.latencyNorm) * w.settlementLatencyPpm) / PPM +
    (normToPpm(norms.liquidityNorm) * w.liquidityConsumptionPpm) / PPM +
    (normToPpm(norms.counterpartyNorm) * w.counterpartyExposurePpm) / PPM +
    (normToPpm(norms.uncertainty) * w.settlementUncertaintyPpm) / PPM +
    (normToPpm(norms.operationalNorm) * w.operationalFailurePpm) / PPM
  );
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
      ? 6 / 10
      : input.edge.quoteClassification === QUOTE_CLASSIFICATIONS.EXECUTABLE
        ? 0
        : 1;
  const operationalNorm = (10_000 - input.edge.operationalReliabilityBps) / 10_000;

  const compositePpm = weightedCompositePpm(
    {
      feeNorm,
      fxNorm,
      latencyNorm,
      liquidityNorm,
      counterpartyNorm,
      uncertainty,
      operationalNorm,
    },
    input.weights,
  );

  return Object.freeze({
    totalCostNorm: feeNorm,
    fxCostNorm: fxNorm,
    settlementLatencyNorm: latencyNorm,
    liquidityConsumptionNorm: liquidityNorm,
    counterpartyExposureNorm: counterpartyNorm,
    settlementUncertaintyNorm: uncertainty,
    operationalFailureNorm: operationalNorm,
    compositeScore: Number(compositePpm) / Number(PPM),
  });
}