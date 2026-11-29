import { createHash, randomUUID } from 'node:crypto';

import { Money } from '../../../money/src/money.ts';
import { estimateDestinationMinor, estimateTotalFees, filterEligibleEdges } from './eligibility.ts';
import { buildHeliosRouteAdvisories, type HeliosRouteIntelligencePort } from './helios.ts';
import { scoreEdgeObjectives, weightsForPreference } from './objectives.ts';
import { ROUTE_OPTIMIZER_VERSION, ROUTE_OPTIMIZATION_PREFERENCES } from './taxonomy.ts';
import { QUOTE_CLASSIFICATIONS } from './taxonomy.ts';
import type {
  PaymentRoutePath,
  RouteOptimizationRequest,
  RouteOptimizationResult,
  RouteRecommendation,
  RouteRiskAssessment,
} from './types.ts';

function pathFromEdge(edge: PaymentRoutePath['edges'][number]): PaymentRoutePath {
  return Object.freeze({
    pathId: edge.edgeId,
    edges: Object.freeze([edge]),
  });
}

function chooseBaseline(eligible: readonly PaymentRoutePath['edges'][number][]): string | null {
  if (eligible.length === 0) {
    return null;
  }
  const sorted = [...eligible].sort((a, b) => {
    if (a.fees.fixedFee.minorUnits !== b.fees.fixedFee.minorUnits) {
      return a.fees.fixedFee.minorUnits < b.fees.fixedFee.minorUnits ? -1 : 1;
    }
    return a.edgeId < b.edgeId ? -1 : 1;
  });
  return sorted[0]!.edgeId;
}

export function optimizePaymentRoute(
  request: RouteOptimizationRequest,
  helios: HeliosRouteIntelligencePort,
): RouteOptimizationResult {
  const { eligible, rejected } = filterEligibleEdges({
    edges: request.graph.edges,
    sourceAmount: request.sourceAmount,
    context: request.context,
  });

  if (eligible.length === 0) {
    return Object.freeze({
      recommendation: null,
      rejected,
      eligiblePathCount: 0,
      baselinePathId: null,
    });
  }

  const feeByEdge = new Map<string, bigint>();
  const destByEdge = new Map<string, bigint>();
  let maxFee = 0n;
  for (const edge of eligible) {
    const fee = estimateTotalFees(edge, request.sourceAmount);
    const dest = estimateDestinationMinor(edge, request.sourceAmount);
    feeByEdge.set(edge.edgeId, fee.minorUnits);
    destByEdge.set(edge.edgeId, dest);
    if (fee.minorUnits > maxFee) {
      maxFee = fee.minorUnits;
    }
  }

  const weights = weightsForPreference(request.preference, request.weights);
  const advisories = buildHeliosRouteAdvisories({
    edges: eligible,
    helios,
    sourceFeeByEdge: feeByEdge,
  });
  const advisoryRefs = advisories.map((row) => row.evidenceRef);

  const scored = eligible.map((edge) => {
    const objectives = scoreEdgeObjectives({
      edge,
      sourceMinor: request.sourceAmount.minorUnits,
      totalFeeMinor: feeByEdge.get(edge.edgeId) ?? 0n,
      destinationMinor: destByEdge.get(edge.edgeId) ?? 0n,
      maxFeeMinor: maxFee,
      weights,
    });
    const destMinor = destByEdge.get(edge.edgeId) ?? 0n;
    const destPreferenceBoost =
      request.preference === 'MAXIMUM_DESTINATION_AMOUNT' ? -Number(destMinor) / 1_000_000_000 : 0;
    return Object.freeze({
      edge,
      objectives,
      sortKey: objectives.compositeScore + destPreferenceBoost,
      destMinor,
    });
  });

  scored.sort((a, b) => {
    if (request.preference === ROUTE_OPTIMIZATION_PREFERENCES.FASTEST_ELIGIBLE_SETTLEMENT) {
      if (a.edge.estimatedSettlementMs !== b.edge.estimatedSettlementMs) {
        return a.edge.estimatedSettlementMs < b.edge.estimatedSettlementMs ? -1 : 1;
      }
    }
    if (request.preference === ROUTE_OPTIMIZATION_PREFERENCES.HIGHEST_SETTLEMENT_RELIABILITY) {
      if (a.edge.operationalReliabilityBps !== b.edge.operationalReliabilityBps) {
        return a.edge.operationalReliabilityBps > b.edge.operationalReliabilityBps ? -1 : 1;
      }
    }
    if (request.preference === ROUTE_OPTIMIZATION_PREFERENCES.MAXIMUM_DESTINATION_AMOUNT) {
      if (a.destMinor !== b.destMinor) {
        return a.destMinor > b.destMinor ? -1 : 1;
      }
    }
    if (request.preference === ROUTE_OPTIMIZATION_PREFERENCES.LOWEST_COUNTERPARTY_CONCENTRATION) {
      if (a.edge.counterpartyRiskBps !== b.edge.counterpartyRiskBps) {
        return a.edge.counterpartyRiskBps < b.edge.counterpartyRiskBps ? -1 : 1;
      }
    }
    if (a.sortKey !== b.sortKey) {
      return a.sortKey < b.sortKey ? -1 : 1;
    }
    return a.edge.edgeId < b.edge.edgeId ? -1 : 1;
  });

  const best = scored[0]!;
  const alternatives = scored.slice(1, 4).map((row) => pathFromEdge(row.edge));
  const recommendedPath = pathFromEdge(best.edge);
  const totalFees = estimateTotalFees(best.edge, request.sourceAmount);
  const destAmount = Money.fromMinorUnits(best.destMinor, request.destinationCurrency);
  const num = best.edge.executableRateNumerator ?? 0n;
  const den = best.edge.executableRateDenominator ?? 1n;

  const risk: RouteRiskAssessment = Object.freeze({
    counterpartyRiskBps: best.edge.counterpartyRiskBps,
    operationalRiskBps: 10_000 - best.edge.operationalReliabilityBps,
    settlementUncertaintyBps:
      best.edge.quoteClassification === QUOTE_CLASSIFICATIONS.EXECUTABLE ? 0 : 2_500,
    heliosAdvisoryRefs: Object.freeze(advisoryRefs),
  });

  const expiresAt =
    best.edge.quoteExpiresAt ??
    request.context.now;

  const explanation = [
    `Selected ${best.edge.edgeId} via ${ROUTE_OPTIMIZER_VERSION}`,
    `preference=${request.preference}`,
    `compositeScore=${best.objectives.compositeScore.toFixed(6)}`,
    `eligible=${eligible.length}`,
    `rejected=${rejected.length}`,
    'Helios advisories attached; deterministic eligibility and scoring govern execution',
  ].join('; ');

  const recommendation: RouteRecommendation = Object.freeze({
    recommendationId: `prism_route_rec_${randomUUID()}`,
    recommendedPath,
    alternativePaths: alternatives,
    sourceAmount: request.sourceAmount,
    expectedDestinationAmount: destAmount,
    totalDisclosedFees: totalFees,
    effectiveFxRateNumerator: num,
    effectiveFxRateDenominator: den,
    settlementEstimateMs: best.edge.estimatedSettlementMs,
    quoteClassification: best.edge.quoteClassification,
    riskAssessment: risk,
    liquidityRequirement: Money.fromMinorUnits(best.destMinor, request.destinationCurrency),
    evidenceRefs: Object.freeze([
      ...(best.edge.evidenceRef ? [best.edge.evidenceRef] : []),
      ...advisoryRefs,
    ]),
    expiresAt,
    explanation,
    objectives: best.objectives,
    preference: request.preference,
    optimizerVersion: ROUTE_OPTIMIZER_VERSION,
  });

  return Object.freeze({
    recommendation,
    rejected,
    eligiblePathCount: eligible.length,
    baselinePathId: chooseBaseline(eligible),
  });
}

export function recommendationAuthorizationFingerprint(recommendation: RouteRecommendation): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        pathId: recommendation.recommendedPath.pathId,
        source: recommendation.sourceAmount.minorUnits.toString(),
        dest: recommendation.expectedDestinationAmount.minorUnits.toString(),
        fees: recommendation.totalDisclosedFees.minorUnits.toString(),
        fxNum: recommendation.effectiveFxRateNumerator.toString(),
        fxDen: recommendation.effectiveFxRateDenominator.toString(),
        quote: recommendation.quoteClassification,
      }),
    )
    .digest('hex');
}