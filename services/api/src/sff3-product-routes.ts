/**
 * SFF3-054 — product capability manifest, sandbox demo, webhooks (notification-only).
 */

import {
  ACCESSIBILITY_LOCALIZATION_NOTES,
  FRONTEND_INTEGRATION_RULES,
  SFF3_PRODUCT_API_CAPABILITY,
  SFF3_WEBHOOK_EVENT_TYPES,
  buildProductCapabilityManifest,
  buildSff3ProductApiReadinessReport,
  buildSff3WebhookEnvelope,
  signSff3WebhookBody,
} from '@solstice/sovereign-financial-fabric/product-apis';
import { FINANCIAL_STATUS_DEFINITIONS } from '@solstice/sovereign-financial-fabric/product-apis';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';
import { assertInternalOperator } from './internal-production-gates.ts';

const SANDBOX_WEBHOOK_SECRET = 'sunrey-sff3-sandbox-webhook-secret';

export type Sff3ProductRouteOptions = {
  readonly operatorToken?: string | undefined;
  readonly repoRoot?: string;
};

export function createSff3ProductRoutes(options: Sff3ProductRouteOptions = {}): readonly RouteDefinition[] {
  const repoRoot = options.repoRoot ?? process.cwd();

  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/product/capabilities',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => {
        const now = new Date().toISOString();
        return {
          status: 200,
          body: buildProductCapabilityManifest(now),
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/product/financial-statuses',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: Object.freeze({
          schema: 'sunrey.sff3.financial-statuses.v1',
          items: FINANCIAL_STATUS_DEFINITIONS,
        }),
      }),
    },
    {
      method: 'GET',
      path: '/api/v1/product/frontend-integration',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: Object.freeze({
          schema: 'sunrey.sff3.frontend-integration.v1',
          rules: FRONTEND_INTEGRATION_RULES,
          accessibility: ACCESSIBILITY_LOCALIZATION_NOTES,
          posture: SFF3_PRODUCT_API_CAPABILITY,
        }),
      }),
    },
    {
      method: 'GET',
      path: '/api/v1/product/readiness',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: buildSff3ProductApiReadinessReport(repoRoot, new Date().toISOString()),
      }),
    },
    {
      method: 'GET',
      path: '/api/v1/sandbox/demo/profile',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: Object.freeze({
          schema: 'sunrey.sff3.sandbox-demo-profile.v1',
          simulationOnly: true,
          explicitlySimulatedFinancialData: true,
          sampleBalancesMinor: Object.freeze({ USD: '250000', SUNREY: '1000000000' }),
          disclaimer: 'Sandbox demonstration data only. Not authoritative ledger state.',
        }),
      }),
    },
    {
      method: 'GET',
      path: '/api/v1/webhooks/sff3/event-types',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: Object.freeze({
          schema: 'sunrey.sff3.webhook-catalog.v1',
          eventTypes: SFF3_WEBHOOK_EVENT_TYPES,
          createsExecutionAuthority: false,
        }),
      }),
    },
    {
      method: 'POST',
      path: '/api/v1/webhooks/sff3/sandbox/deliver',
      endpointClass: 'test',
      requiresIdempotency: true,
      schema: {
        body: {
          kind: 'object',
          required: ['eventType', 'tenantId'],
          properties: {
            eventType: { kind: 'string', min: 1, max: 64 },
            tenantId: { kind: 'string', min: 1, max: 128 },
            payload: { kind: 'object' },
          },
        },
      },
      handler: async ({ body, ctx, headers }) => {
        assertInternalOperator(headers, options.operatorToken);
        const record = body as { eventType: string; tenantId: string; payload?: Record<string, unknown> };
        const eventType = record.eventType;
        if (!(SFF3_WEBHOOK_EVENT_TYPES as readonly string[]).includes(eventType)) {
          throw new PlatformApiError({
            code: 'UNSUPPORTED_CAPABILITY',
            message: `unsupported webhook event type: ${eventType}`,
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        const envelope = buildSff3WebhookEnvelope({
          eventType: eventType as (typeof SFF3_WEBHOOK_EVENT_TYPES)[number],
          tenantId: record.tenantId,
          correlationId: ctx.correlationId,
          occurredAt: new Date().toISOString(),
          payload: record.payload ?? {},
        });
        const bodyUtf8 = JSON.stringify(envelope);
        const timestamp = String(Math.floor(Date.now() / 1000));
        const signature = signSff3WebhookBody(SANDBOX_WEBHOOK_SECRET, bodyUtf8, timestamp);
        return {
          status: 200,
          body: Object.freeze({
            delivered: true,
            createsExecutionAuthority: false,
            envelope,
            signing: Object.freeze({
              timestamp,
              signature,
              scheme: 'sunrey-sff3-hmac-v1',
            }),
          }),
        };
      },
    },
  ]);
}