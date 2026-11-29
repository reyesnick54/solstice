/**
 * NEXUS Commercial Documents API (simulation). Document orchestration only — not Execution Authority.
 */

import {
  NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY,
  NexusCommercialDocumentsSdk,
  runPcdSimulationScenarios,
} from '@solstice/sovereign-financial-fabric/nexus/commercial-documents';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition, RouteHandler } from './http.ts';

const globalService = NexusCommercialDocumentsSdk.createService();

function requireSession(ctx: { userId: string | null }): string {
  if (!ctx.userId) {
    throw new PlatformApiError({
      code: 'AUTHENTICATION_REQUIRED',
      message: 'authenticated session required',
      category: 'AUTHENTICATION',
      retryable: false,
      httpStatus: 401,
    });
  }
  return ctx.userId;
}

export function createNexusCommercialDocumentRoutes(): RouteDefinition[] {
  return [
    {
      method: 'GET',
      path: '/api/v1/nexus/commercial-documents/capabilities',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: {
          capability: NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY,
          contractAcceptanceAuthorizesPayment: false,
          signaturesAreNotLegalEnforceabilityClaims: true,
        },
      }),
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/commercial-documents/simulation-scenarios',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: { scenarios: runPcdSimulationScenarios() },
      }),
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/commercial-documents/invoices/:invoiceId',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: (async ({ params, ctx }: Parameters<RouteHandler>[0]) => {
        requireSession(ctx);
        const invoiceId = params.invoiceId ?? '';
        const invoice = globalService.store.getInvoice(invoiceId);
        if (!invoice) {
          throw new PlatformApiError({
            code: 'NOT_FOUND',
            message: 'invoice not found',
            category: 'NOT_FOUND',
            retryable: false,
            httpStatus: 404,
          });
        }
        return { status: 200, body: { invoice } };
      }) satisfies RouteHandler,
    },
    {
      method: 'GET',
      path: '/api/v1/institution/nexus/commercial-documents/agreements/:agreementId/versions',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: (async ({ params, ctx }: Parameters<RouteHandler>[0]) => {
        requireSession(ctx);
        const agreementId = params.agreementId ?? '';
        const versions = globalService.store.listAgreementVersions(agreementId);
        return { status: 200, body: { agreementId, versions } };
      }) satisfies RouteHandler,
    },
  ];
}