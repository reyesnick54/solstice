/**
 * SFF3-054 PRISM enterprise merchant APIs (simulation).
 */

import {
  METL_FIXTURE_MERCHANT_ACCOMMODATION,
  createPrismMetlService,
  fixtureOffer,
  InMemoryMerchantRegistryStore,
} from '@solstice/payments/prism-merchant-economic-translation';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';
import { tenantIdFromHeaders } from '@solstice/sovereign-financial-fabric/product-apis';

const registry = new InMemoryMerchantRegistryStore();
registry.registerMerchant(METL_FIXTURE_MERCHANT_ACCOMMODATION);
registry.registerOffer(fixtureOffer());
const metl = createPrismMetlService(registry);

export function createPrismEnterpriseRoutes(): readonly RouteDefinition[] {
  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/prism/enterprise/capabilities',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: Object.freeze({
          schema: 'sunrey.prism.enterprise.capabilities.v1',
          productionActive: false,
          supported: Object.freeze(['merchant.onboarding', 'payment.quotation', 'settlement.reporting']),
        }),
      }),
    },
    {
      method: 'POST',
      path: '/api/v1/prism/enterprise/merchants',
      endpointClass: 'sensitive',
      requiresIdempotency: true,
      handler: async ({ body, headers }) => {
        const tenantId = tenantIdFromHeaders(headers, 'merchant');
        if (!tenantId) {
          throw validation('X-Prism-Merchant-Id header required');
        }
        if (!registry.getMerchant(tenantId)) {
          registry.registerMerchant({
            ...METL_FIXTURE_MERCHANT_ACCOMMODATION,
            merchantId: tenantId,
          });
        }
        return {
          status: 201,
          body: Object.freeze({
            merchantId: tenantId,
            sandboxOnly: true,
          }),
        };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/prism/enterprise/payments/quote',
      endpointClass: 'sensitive',
      requiresIdempotency: true,
      handler: async ({ body, headers }) => {
        const tenantId = tenantIdFromHeaders(headers, 'merchant');
        if (!tenantId) {
          throw validation('X-Prism-Merchant-Id header required');
        }
        const registered = registry.getMerchant(tenantId);
        if (!registered) {
          throw forbidden(`merchant tenant ${tenantId} is not registered`);
        }
        const record = body as { amountMinor?: string; currency?: string };
        return {
          status: 200,
          body: Object.freeze({
            schema: 'sunrey.prism.enterprise.payment-quote.v1',
            status: 'INDICATIVE_QUOTATION',
            merchantId: tenantId,
            amountMinor: record.amountMinor ?? '10000',
            currency: record.currency ?? 'USD',
            offer: fixtureOffer(),
            executable: false,
            simulationOnly: true,
          }),
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/prism/enterprise/reporting/summary',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        const tenantId = tenantIdFromHeaders(headers, 'merchant');
        if (!tenantId) {
          throw validation('X-Prism-Merchant-Id header required');
        }
        return {
          status: 200,
          body: Object.freeze({
            schema: 'sunrey.prism.enterprise.reporting.v1',
            merchantId: tenantId,
            monitoring: metl.monitoring.snapshot({
              pendingPurchases: 0,
              pendingRefunds: 0,
              pendingPayouts: 0,
              fulfillmentGaps: 0,
              financialDiscrepancies: 0,
            }),
            simulationOnly: true,
          }),
        };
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

function forbidden(message: string): PlatformApiError {
  return new PlatformApiError({
    code: 'AUTHORIZATION_DENIED',
    message,
    category: 'AUTHORIZATION',
    retryable: false,
    httpStatus: 403,
  });
}