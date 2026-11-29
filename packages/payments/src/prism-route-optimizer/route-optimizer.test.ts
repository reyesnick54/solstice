import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import { benchmarkAgainstBaseline } from './benchmark.ts';
import { createUsdSarSimulationGraph } from './graph.ts';
import { createSimulationHeliosRoutePort } from './helios.ts';
import { optimizePaymentRoute, recommendationAuthorizationFingerprint } from './optimizer.ts';
import { QUOTE_CLASSIFICATIONS, ROUTE_OPTIMIZATION_PREFERENCES } from './taxonomy.ts';
import { handleRouteFailover } from './failover.ts';
import { sandboxOptimizePaymentRoute } from './sandbox.ts';
import { bindRouteRecommendationToEscpCapsule } from './escp-bridge.ts';
import { createInMemoryRouteLiquidityReservationPort } from './liquidity-reservation.ts';
import type { RouteEligibilityContext } from './types.ts';

const NOW = asUtcInstant('2026-11-29T12:00:00.000Z');
const SOURCE = Money.fromMinorUnits(10_000_00n, 'USD');

function baseContext(overrides?: Partial<RouteEligibilityContext>): RouteEligibilityContext {
  return Object.freeze({
    now: NOW,
    corridorId: 'US-SA-USD-SAR',
    sourceJurisdiction: 'US',
    destinationJurisdiction: 'SA',
    institutionEligible: true,
    customerEligible: true,
    customerAccountActive: true,
    providerAuthorized: true,
    sanctionsHit: false,
    complianceControlsOk: true,
    institutionLiquidityRequired: SOURCE,
    riskLimitMinor: 1_000_000_000_00n,
    permittedFundingMethods: Object.freeze([
      'BANK_ACCOUNT',
      'INSTITUTIONAL_PREFUND',
      'PRISM_PROVIDER_SETTLEMENT',
    ]),
    permittedProviders: null,
    assetFirewallOk: true,
    acceptedQuoteRequired: false,
    quoteAccepted: true,
    externalExecutionStateUnknown: false,
    ...overrides,
  });
}

describe('PRISM route optimizer — eligibility', () => {
  it('rejects ineligible routes before optimization', () => {
    const graph = createUsdSarSimulationGraph(NOW);
    const result = optimizePaymentRoute(
      {
        graph,
        sourceAmount: SOURCE,
        destinationCurrency: 'SAR',
        context: baseContext(),
        preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
      },
      createSimulationHeliosRoutePort(),
    );
    const reasons = new Set(result.rejected.map((r) => r.reason));
    assert.ok(reasons.has('quote_expired'));
    assert.ok(reasons.has('insufficient_liquidity'));
    assert.ok(reasons.has('provider_unavailable'));
    assert.ok(result.eligiblePathCount >= 4);
    assert.ok(result.recommendation);
    assert.equal(result.recommendation.quoteClassification, QUOTE_CLASSIFICATIONS.EXECUTABLE);
  });
});

describe('PRISM route optimizer — USD→SAR simulation', () => {
  it('compares routes with identical source amount', () => {
    const response = sandboxOptimizePaymentRoute({
      sourceAmountMinor: 10_000_00n,
      sourceCurrency: 'USD',
      destinationCurrency: 'SAR',
      preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
    });
    assert.equal(response.simulation, true);
    assert.ok(response.result.recommendation);
    assert.ok(response.result.eligiblePathCount >= 3);
    for (const alt of response.result.recommendation!.alternativePaths) {
      assert.equal(alt.edges.length, 1);
    }
  });

  it('respects optimization preference for fastest settlement', () => {
    const response = sandboxOptimizePaymentRoute({
      sourceAmountMinor: 10_000_00n,
      sourceCurrency: 'USD',
      destinationCurrency: 'SAR',
      preference: ROUTE_OPTIMIZATION_PREFERENCES.FASTEST_ELIGIBLE_SETTLEMENT,
    });
    assert.equal(
      response.result.recommendation?.recommendedPath.pathId,
      'sim-prism-stablecoin-usd-sar',
    );
  });
});

describe('PRISM route optimizer — quotations and failover', () => {
  it('distinguishes executable from expired quotations', () => {
    const graph = createUsdSarSimulationGraph(NOW);
    const expiredOnly = graph.edges.find((e) => e.edgeId === 'sim-expired-fx-quote-usd-sar')!;
    assert.equal(expiredOnly.quoteClassification, QUOTE_CLASSIFICATIONS.EXPIRED);
    const result = optimizePaymentRoute(
      {
        graph,
        sourceAmount: SOURCE,
        destinationCurrency: 'SAR',
        context: baseContext(),
        preference: ROUTE_OPTIMIZATION_PREFERENCES.LOWEST_TOTAL_COST,
      },
      createSimulationHeliosRoutePort(),
    );
    assert.ok(
      result.rejected.some(
        (row) => row.edgeId === 'sim-expired-fx-quote-usd-sar' && row.reason === 'quote_expired',
      ),
    );
  });

  it('requires reauthorization on material failover changes', () => {
    const graph = createUsdSarSimulationGraph(NOW);
    const initial = optimizePaymentRoute(
      {
        graph,
        sourceAmount: SOURCE,
        destinationCurrency: 'SAR',
        context: baseContext(),
        preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
      },
      createSimulationHeliosRoutePort(),
    );
    assert.ok(initial.recommendation);
    const fp = recommendationAuthorizationFingerprint(initial.recommendation!);
    const failover = handleRouteFailover(
      {
        priorRecommendation: initial.recommendation!,
        authorizationFingerprint: fp,
        context: baseContext(),
        graph,
        sourceAmount: SOURCE,
        destinationCurrency: 'SAR',
        preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
        unavailablePathId: initial.recommendation!.recommendedPath.pathId,
      },
      createSimulationHeliosRoutePort(),
    );
    assert.equal(failover.outcome, 'REQUOTE');
    if (failover.outcome === 'REQUOTE') {
      assert.ok(failover.recommendation.recommendedPath.pathId !== initial.recommendation!.recommendedPath.pathId);
    }
  });

  it('defers when external execution state is unknown', () => {
    const graph = createUsdSarSimulationGraph(NOW);
    const initial = optimizePaymentRoute(
      {
        graph,
        sourceAmount: SOURCE,
        destinationCurrency: 'SAR',
        context: baseContext(),
        preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
      },
      createSimulationHeliosRoutePort(),
    );
    assert.ok(initial.recommendation);
    const failover = handleRouteFailover(
      {
        priorRecommendation: initial.recommendation!,
        authorizationFingerprint: 'fp',
        context: baseContext({ externalExecutionStateUnknown: true }),
        graph,
        sourceAmount: SOURCE,
        destinationCurrency: 'SAR',
        preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
        unavailablePathId: initial.recommendation!.recommendedPath.pathId,
      },
      createSimulationHeliosRoutePort(),
    );
    assert.equal(failover.outcome, 'DEFER');
  });
});

describe('PRISM route optimizer — ESCP and liquidity', () => {
  it('binds recommendation to Economic Settlement Capsule draft', () => {
    const response = sandboxOptimizePaymentRoute({
      sourceAmountMinor: 5_000_00n,
      sourceCurrency: 'USD',
      destinationCurrency: 'SAR',
      preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
    });
    const rec = response.result.recommendation!;
    const capsule = bindRouteRecommendationToEscpCapsule(rec, 'SIM_PROVIDER');
    assert.equal(capsule.schemaVersion, 'SFF_SETTLEMENT_CAPSULE_V1');
    assert.equal(capsule.routePathId, rec.recommendedPath.pathId);
    assert.equal(capsule.legs.length, 2);
  });

  it('reserves liquidity through authority-gated port', () => {
    const port = createInMemoryRouteLiquidityReservationPort();
    const reserved = port.reserve({
      pathId: 'sim-local-payout-partner-usd-sar',
      amount: Money.fromMinorUnits(1_000_00n, 'SAR'),
      authorityId: 'ea_sim_test',
      idempotencyKey: 'idem_1',
    });
    assert.equal(reserved.ok, true);
    const again = port.reserve({
      pathId: 'sim-local-payout-partner-usd-sar',
      amount: Money.fromMinorUnits(1_000_00n, 'SAR'),
      authorityId: 'ea_sim_test',
      idempotencyKey: 'idem_1',
    });
    assert.equal(again.ok, true);
    if (reserved.ok && again.ok) {
      assert.equal(reserved.reservationId, again.reservationId);
    }
  });
});

describe('PRISM route optimizer — benchmark', () => {
  it('records optimizer vs baseline comparison', () => {
    const response = sandboxOptimizePaymentRoute({
      sourceAmountMinor: 10_000_00n,
      sourceCurrency: 'USD',
      destinationCurrency: 'SAR',
      preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
    });
    const rec = response.result.recommendation!;
    const bench = benchmarkAgainstBaseline(
      response.result,
      1.0,
      rec.objectives.compositeScore,
    );
    assert.ok(bench.optimizedPathId);
    assert.ok(bench.eligibleCount > 0);
  });
});