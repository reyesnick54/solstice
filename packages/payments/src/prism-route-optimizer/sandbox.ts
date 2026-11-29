import { asUtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import { createUsdSarSimulationGraph } from './graph.ts';
import { createSimulationHeliosRoutePort } from './helios.ts';
import { optimizePaymentRoute } from './optimizer.ts';
import { ROUTE_OPTIMIZATION_PREFERENCES } from './taxonomy.ts';
import type { RouteEligibilityContext, RouteOptimizationResult } from './types.ts';

export type SandboxRouteOptimizeRequest = {
  readonly sourceAmountMinor: bigint;
  readonly sourceCurrency: string;
  readonly destinationCurrency: string;
  readonly preference: (typeof ROUTE_OPTIMIZATION_PREFERENCES)[keyof typeof ROUTE_OPTIMIZATION_PREFERENCES];
  readonly nowUtc?: string;
  readonly customerEligible?: boolean;
  readonly quoteAccepted?: boolean;
};

export type SandboxRouteOptimizeResponse = {
  readonly simulation: true;
  readonly result: RouteOptimizationResult;
  readonly disclaimer: string;
};

export function sandboxOptimizePaymentRoute(request: SandboxRouteOptimizeRequest): SandboxRouteOptimizeResponse {
  const now = asUtcInstant(request.nowUtc ?? '2026-11-29T12:00:00.000Z');
  const graph = createUsdSarSimulationGraph(now);
  const sourceAmount = Money.fromMinorUnits(request.sourceAmountMinor, request.sourceCurrency);
  const context: RouteEligibilityContext = Object.freeze({
    now,
    corridorId: 'US-SA-USD-SAR',
    sourceJurisdiction: 'US',
    destinationJurisdiction: 'SA',
    institutionEligible: true,
    customerEligible: request.customerEligible ?? true,
    customerAccountActive: true,
    providerAuthorized: true,
    sanctionsHit: false,
    complianceControlsOk: true,
    institutionLiquidityRequired: Money.fromMinorUnits(request.sourceAmountMinor, request.sourceCurrency),
    riskLimitMinor: 1_000_000_000_00n,
    permittedFundingMethods: Object.freeze([
      'BANK_ACCOUNT',
      'INSTITUTIONAL_PREFUND',
      'PRISM_PROVIDER_SETTLEMENT',
    ]),
    permittedProviders: null,
    assetFirewallOk: true,
    acceptedQuoteRequired: false,
    quoteAccepted: request.quoteAccepted ?? true,
    externalExecutionStateUnknown: false,
  });

  const result = optimizePaymentRoute(
    {
      graph,
      sourceAmount,
      destinationCurrency: request.destinationCurrency,
      context,
      preference: request.preference,
    },
    createSimulationHeliosRoutePort(),
  );

  return Object.freeze({
    simulation: true,
    result,
    disclaimer:
      'Sandbox routing output uses simulated corridors only. No claim of live corridor availability or market pricing.',
  });
}