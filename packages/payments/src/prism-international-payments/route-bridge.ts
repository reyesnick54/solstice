import { Money } from '../../../money/src/money.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import {
  createSimulationHeliosRoutePort,
  optimizePaymentRoute,
  ROUTE_OPTIMIZATION_PREFERENCES,
} from '../prism-route-optimizer/index.ts';
import { corridorSimulatorKey, internationalSimulationGraph } from './simulator.ts';
import type { RouteEligibilityContext, RouteOptimizationResult } from '../prism-route-optimizer/types.ts';
import type { InternationalPaymentCorridorRecord, InternationalPaymentIntent } from './types.ts';

export function buildRouteEligibilityContext(input: {
  readonly corridor: InternationalPaymentCorridorRecord;
  readonly intent: InternationalPaymentIntent;
  readonly now: UtcInstant;
  readonly sanctionsHit?: boolean;
  readonly externalExecutionStateUnknown?: boolean;
}): RouteEligibilityContext {
  return Object.freeze({
    now: input.now,
    corridorId: input.corridor.corridorId,
    sourceJurisdiction: input.corridor.originJurisdiction,
    destinationJurisdiction: input.corridor.destinationJurisdiction,
    institutionEligible: true,
    customerEligible: true,
    customerAccountActive: true,
    providerAuthorized: true,
    sanctionsHit: input.sanctionsHit ?? false,
    complianceControlsOk: input.intent.complianceEvidence.sanctionsCleared,
    institutionLiquidityRequired: input.intent.sourceAmount,
    riskLimitMinor: input.corridor.maximumTransferMinor,
    permittedFundingMethods: input.corridor.eligibleFundingMethods,
    permittedProviders: null,
    assetFirewallOk: true,
    acceptedQuoteRequired: input.intent.fxQuotationRef !== null,
    quoteAccepted: input.intent.fxQuotationRef !== null,
    externalExecutionStateUnknown: input.externalExecutionStateUnknown ?? false,
  });
}

export function optimizeInternationalPaymentRoute(input: {
  readonly corridor: InternationalPaymentCorridorRecord;
  readonly intent: InternationalPaymentIntent;
  readonly now: UtcInstant;
  readonly sanctionsHit?: boolean;
}): RouteOptimizationResult {
  const simKey = corridorSimulatorKey(input.corridor.corridorId);
  const graph = internationalSimulationGraph(simKey ?? 'USD-SAR', input.now);
  const context = buildRouteEligibilityContext(input);
  return optimizePaymentRoute(
    {
      graph,
      sourceAmount: input.intent.sourceAmount,
      destinationCurrency: input.intent.destinationCurrency,
      context,
      preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
    },
    createSimulationHeliosRoutePort(),
  );
}