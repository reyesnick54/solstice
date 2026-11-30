/**
 * SFF3-054 NEXUS developer APIs (productive capacity SDK contracts).
 */

import {
  createProductiveCapacityDiscoveryEngine,
  createProductiveCapacityProviderSdk,
  fixtureGpuOffer,
  FIXTURE_NOW,
  FIXTURE_SECRET,
  ProductiveCapacityReservationEngine,
  ProductiveCapacityReservationStore,
  SimulatedProviderConfirmationPort,
  InMemoryPegClaimPort,
} from '@solstice/sovereign-financial-fabric/nexus/productive-capacity';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';
import { tenantIdFromHeaders } from '@solstice/sovereign-financial-fabric/product-apis';

const FIXTURE_OFFER = fixtureGpuOffer({
  offerId: 'dev_fixture_gpu',
  operatorRef: 'provider:dev',
  quantity: '500',
  gpuModel: 'H100',
  priceMinor: '2500000',
  windowStart: '2026-12-01T00:00:00.000Z',
  windowEnd: '2026-12-31T00:00:00.000Z',
});

const discovery = createProductiveCapacityDiscoveryEngine();
const store = new ProductiveCapacityReservationStore();
const reservationEngine = new ProductiveCapacityReservationEngine({
  discovery,
  store,
  providerConfirmation: new SimulatedProviderConfirmationPort(),
  mandate: {
    mandateActive: () => true,
  },
  pegClaims: new InMemoryPegClaimPort(),
  signingSecretUtf8: FIXTURE_SECRET,
});
reservationEngine.registerOffer(FIXTURE_OFFER);
const sdk = createProductiveCapacityProviderSdk({
  discovery,
  reservationEngine,
  signingSecretUtf8: FIXTURE_SECRET,
});

export function createNexusDeveloperRoutes(): readonly RouteDefinition[] {
  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/nexus/developer/capabilities',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: Object.freeze({
          schema: 'sunrey.nexus.developer.capabilities.v1',
          relayOperationsIndependent: true,
          economicMessageConstruction: true,
          capacityAdvertisement: true,
          productionActive: false,
        }),
      }),
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/developer/capacity/offers',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ query }) => {
        const offers = sdk.discover({
          resourceClassification: query.capacityClass ?? 'COMPUTE_GPU',
          windowStart: '2026-12-01T00:00:00.000Z',
          windowEnd: '2026-12-31T00:00:00.000Z',
          nowUtc: FIXTURE_NOW,
        });
        return {
          status: 200,
          body: Object.freeze({ schema: 'sunrey.nexus.developer.offers.v1', items: offers }),
        };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/nexus/developer/capacity/reservations',
      endpointClass: 'sensitive',
      requiresIdempotency: true,
      handler: async ({ body, headers }) => {
        const appId = tenantIdFromHeaders(headers, 'developer');
        if (!appId) {
          throw validation('X-Sunrey-Developer-App-Id header required');
        }
        const record = body as { offerId?: string; quantity?: string };
        const result = await sdk.reserve({
          offer: FIXTURE_OFFER,
          quantity: record.quantity ?? '1',
          principalRef: appId,
          windowStart: '2026-12-05T00:00:00.000Z',
          windowEnd: '2026-12-06T00:00:00.000Z',
          mandateRef: 'mandate:dev-sandbox',
          nowUtc: FIXTURE_NOW,
          reservationExpiresAt: '2026-12-07T00:00:00.000Z',
        });
        if (!result.ok) {
          throw validation(result.message);
        }
        return { status: 201, body: Object.freeze({ reservation: result.value, simulationOnly: true }) };
      },
    },
  ]);
}

function validation(message: string): PlatformApiError {
  return new PlatformApiError({
    code: 'VALIDATION_FAILED',
    message,
    category: 'VALIDATION',
    retryable: false,
    httpStatus: 400,
  });
}