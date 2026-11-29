/**
 * PRISM Merchant Economic Translation Layer (simulation).
 */

import {
  METL_FIXTURE_MERCHANT_ACCOMMODATION,
  METL_FIXTURE_NOW,
  buildHeliosMetlAdvisory,
  createPrismMetlService,
  createSimulationHeliosMetlPort,
  fixtureOffer,
  InMemoryMerchantRegistryStore,
  runPrismMetlScenarioSuite,
  serializeHeliosAdvisoryForApi,
  serializeMerchantOffersForApi,
  serializeMerchantRegistryForApi,
  serializeMetlMonitoringForApi,
} from '@solstice/payments/prism-merchant-economic-translation';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';

const registry = new InMemoryMerchantRegistryStore();
registry.registerMerchant(METL_FIXTURE_MERCHANT_ACCOMMODATION);
registry.registerOffer(fixtureOffer());
const heliosPort = createSimulationHeliosMetlPort(registry);
const metlService = createPrismMetlService(registry);

export type PrismMetlRoutesOptions = {
  readonly environment?: 'simulation';
};

export function createPrismMetlRoutes(options: PrismMetlRoutesOptions = {}): readonly RouteDefinition[] {
  const environment = options.environment ?? 'simulation';

  const assertSimulation = () => {
    if (environment !== 'simulation') {
      throw new PlatformApiError({
        code: 'SANDBOX_ONLY',
        message: 'PRISM METL routes are simulation-only',
        category: 'POLICY',
        retryable: false,
        httpStatus: 403,
      });
    }
  };

  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/prism/metl/merchants',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return {
          status: 200,
          body: serializeMerchantRegistryForApi(registry.listActiveMerchants()),
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/prism/metl/offers',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return {
          status: 200,
          body: serializeMerchantOffersForApi(registry.listOffersForMerchant(METL_FIXTURE_MERCHANT_ACCOMMODATION.merchantId)),
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/prism/metl/helios/advisory',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        const offers = registry.listOffersForMerchant(METL_FIXTURE_MERCHANT_ACCOMMODATION.merchantId);
        const advisory = buildHeliosMetlAdvisory({
          port: heliosPort,
          merchants: registry.listActiveMerchants(),
          offers,
          routes: ['rail:sim:gbp-domestic', 'rail:EXTERNAL_STABLECOIN_SETTLEMENT_PROVIDER:sim'],
          amountMinor: offers[0]?.purchasePriceMinor ?? 0n,
          currency: offers[0]?.currency ?? 'GBP',
          entitlementRef: null,
        });
        return { status: 200, body: serializeHeliosAdvisoryForApi(advisory) };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/prism/metl/monitoring',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        const snapshot = metlService.monitoring.snapshot({
          pendingPurchases: 0,
          pendingRefunds: 0,
          pendingPayouts: 0,
          fulfillmentGaps: 0,
          financialDiscrepancies: 0,
        });
        void METL_FIXTURE_NOW;
        return { status: 200, body: serializeMetlMonitoringForApi(snapshot) };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/prism/metl/scenarios',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return {
          status: 200,
          body: Object.freeze({
            schema: 'sunrey.prism.metl.scenarios.v1',
            results: runPrismMetlScenarioSuite(),
          }),
        };
      },
    },
  ]);
}