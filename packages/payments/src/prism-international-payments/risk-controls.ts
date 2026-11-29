import type { UtcInstant } from '../../../domain/src/time.ts';
import type { RouteRecommendation } from '../prism-route-optimizer/types.ts';
import { QUOTE_CLASSIFICATIONS } from '../prism-route-optimizer/taxonomy.ts';
import type { MultiLegFxExecutionPlan } from './types.ts';
import { fxPlanHasExpiredLeg } from './fx-plan.ts';

export type FxRiskSignal =
  | 'QUOTE_EXPIRED'
  | 'VOLATILITY'
  | 'LIQUIDITY_SHORTFALL'
  | 'CURRENCY_MISMATCH'
  | 'SETTLEMENT_DELAY'
  | 'COUNTERPARTY_CONCENTRATION'
  | 'STABLECOIN_DEPEG'
  | 'UNSUPPORTED_CONVERSION'
  | 'UNCOVERED_SETTLEMENT_EXPOSURE';

export type FxRiskAssessment = {
  readonly blocked: boolean;
  readonly signals: readonly FxRiskSignal[];
  readonly reason: string;
};

export function assessInternationalFxRisk(input: {
  readonly recommendation: RouteRecommendation | null;
  readonly fxPlan: MultiLegFxExecutionPlan | null;
  readonly now: UtcInstant;
  readonly stablecoinDepegDetected?: boolean;
  readonly uncoveredExposureMinor?: bigint;
}): FxRiskAssessment {
  const signals: FxRiskSignal[] = [];
  if (!input.recommendation) {
    const unsupportedSignals: readonly FxRiskSignal[] = Object.freeze(['UNSUPPORTED_CONVERSION']);
    return Object.freeze({
      blocked: true,
      signals: unsupportedSignals,
      reason: 'no_route_recommendation',
    });
  }
  if (input.recommendation.quoteClassification === QUOTE_CLASSIFICATIONS.EXPIRED) {
    signals.push('QUOTE_EXPIRED');
  }
  for (const edge of input.recommendation.recommendedPath.edges) {
    if (edge.quoteClassification === QUOTE_CLASSIFICATIONS.UNAVAILABLE) {
      signals.push('UNSUPPORTED_CONVERSION');
    }
    if (edge.sourceCurrency === edge.destinationCurrency && edge.fees.fxSpreadBps > 0) {
      signals.push('CURRENCY_MISMATCH');
    }
    if (edge.liquidityCapacity.minorUnits < input.recommendation.sourceAmount.minorUnits) {
      signals.push('LIQUIDITY_SHORTFALL');
    }
    if (edge.counterpartyRiskBps > 500) {
      signals.push('COUNTERPARTY_CONCENTRATION');
    }
    if (edge.estimatedSettlementMs > 7_200_000n) {
      signals.push('SETTLEMENT_DELAY');
    }
    if (edge.settlementInstrument.includes('STABLECOIN') && input.stablecoinDepegDetected) {
      signals.push('STABLECOIN_DEPEG');
    }
  }
  if (input.fxPlan && fxPlanHasExpiredLeg(input.fxPlan, input.now)) {
    signals.push('QUOTE_EXPIRED');
  }
  if ((input.uncoveredExposureMinor ?? 0n) > 0n) {
    signals.push('UNCOVERED_SETTLEMENT_EXPOSURE');
  }
  const blockingSignals: ReadonlySet<FxRiskSignal> = new Set([
    'QUOTE_EXPIRED',
    'LIQUIDITY_SHORTFALL',
    'UNSUPPORTED_CONVERSION',
    'STABLECOIN_DEPEG',
    'UNCOVERED_SETTLEMENT_EXPOSURE',
    'CURRENCY_MISMATCH',
  ]);
  const blocked = signals.some((signal) => blockingSignals.has(signal));
  return Object.freeze({
    blocked,
    signals: Object.freeze(signals),
    reason: blocked ? signals.filter((s) => blockingSignals.has(s)).join(',') : 'risk_ok',
  });
}