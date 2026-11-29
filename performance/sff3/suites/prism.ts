import { asUtcInstant } from '../../../packages/domain/src/time.ts';
import { Money } from '../../../packages/money/src/money.ts';
import { createUsdSarSimulationGraph } from '../../../packages/payments/src/prism-route-optimizer/graph.ts';
import { createSimulationHeliosRoutePort } from '../../../packages/payments/src/prism-route-optimizer/helios.ts';
import { optimizePaymentRoute } from '../../../packages/payments/src/prism-route-optimizer/optimizer.ts';
import { ROUTE_OPTIMIZATION_PREFERENCES } from '../../../packages/payments/src/prism-route-optimizer/taxonomy.ts';
import { sandboxOptimizePaymentRoute } from '../../../packages/payments/src/prism-route-optimizer/sandbox.ts';
import { bindRouteRecommendationToEscpCapsule } from '../../../packages/payments/src/prism-route-optimizer/escp-bridge.ts';
import { captureEnvironment } from '../../lib/env-metadata.ts';
import type { SuiteResult } from '../../lib/report.ts';
import { summarizeLatencyMs, timeMs } from '../../lib/stats.ts';

const NOW = asUtcInstant('2026-11-29T15:00:00.000Z');
const SOURCE = Money.fromMinorUnits(10_000_00n, 'USD');

export async function runPrismSuite(profile: 'ci' | 'full'): Promise<SuiteResult> {
  const started = Date.now();
  const samples = profile === 'ci' ? 12 : 35;
  const graph = createUsdSarSimulationGraph(NOW);
  const context = Object.freeze({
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
    permittedFundingMethods: Object.freeze(['BANK_ACCOUNT', 'INSTITUTIONAL_PREFUND', 'PRISM_PROVIDER_SETTLEMENT']),
    permittedProviders: null,
    assetFirewallOk: true,
    acceptedQuoteRequired: false,
    quoteAccepted: true,
    externalExecutionStateUnknown: false,
  });

  const routeSamples: number[] = [];
  const quoteSamples: number[] = [];
  const escSamples: number[] = [];

  for (let i = 0; i < samples; i += 1) {
    routeSamples.push(
      await timeMs(() => {
        optimizePaymentRoute(
          {
            graph,
            sourceAmount: SOURCE,
            destinationCurrency: 'SAR',
            context,
            preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
          },
          createSimulationHeliosRoutePort(),
        );
      }),
    );
    quoteSamples.push(
      await timeMs(() => {
        sandboxOptimizePaymentRoute({
          sourceAmountMinor: 10_000_00n,
          sourceCurrency: 'USD',
          destinationCurrency: 'SAR',
          preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
        });
      }),
    );
    const opt = optimizePaymentRoute(
      {
        graph,
        sourceAmount: SOURCE,
        destinationCurrency: 'SAR',
        context,
        preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
      },
      createSimulationHeliosRoutePort(),
    );
    escSamples.push(
      await timeMs(() => {
        if (opt.recommendation) {
          bindRouteRecommendationToEscpCapsule(opt.recommendation, `provider-sim-${i}`);
        }
      }),
    );
  }

  return {
    suite: 'prism',
    status: 'BENCHMARKED',
    durationMs: Date.now() - started,
    cases: [
      { name: 'route_optimization', latency: summarizeLatencyMs(routeSamples), status: 'BENCHMARKED' },
      { name: 'executable_quotation', latency: summarizeLatencyMs(quoteSamples), status: 'BENCHMARKED' },
      { name: 'esc_capsule_generation', latency: summarizeLatencyMs(escSamples), status: 'BENCHMARKED' },
    ],
    environment: captureEnvironment({ benchmarkTool: 'sff3-059', benchmarkToolVersion: 'prism-suite' }),
    notes: ['Sandbox providers only; liquidity contention measured via route optimizer fixtures'],
  };
}