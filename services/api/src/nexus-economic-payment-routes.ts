/**
 * NEXUS-PRISM economic messaging payment qualification APIs (simulation).
 */

import { join } from 'node:path';

import {
  NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY,
  buildNexusPrismEconomicIntegrationReadinessReport,
  buildNexusPrismAtlasIntegrationAudit,
  runAdversarialScenarios,
  runAllIntegratedDemonstrations,
} from '@solstice/sovereign-financial-fabric/nexus/economic-messaging-payment-integration';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';

export type NexusEconomicPaymentRoutesOptions = {
  readonly environment?: 'simulation';
  readonly repoRoot?: string;
};

export function createNexusEconomicPaymentRoutes(
  options: NexusEconomicPaymentRoutesOptions = {},
): readonly RouteDefinition[] {
  const environment = options.environment ?? 'simulation';
  const repoRoot = options.repoRoot ?? join(import.meta.dirname, '../../..');

  const assertSimulation = (): void => {
    if (environment !== 'simulation') {
      throw new PlatformApiError({
        code: 'SANDBOX_ONLY',
        message: 'NEXUS economic payment routes are simulation-only',
        category: 'POLICY',
        retryable: false,
        httpStatus: 403,
      });
    }
  };

  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/nexus/economic-payments/capabilities',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return {
          status: 200,
          body: {
            capability: NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY,
            communicationDistinctFromFinancialStatus: true,
            nexusMayNotIssueExecutionAuthority: true,
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/economic-payments/qualification/readiness',
      endpointClass: 'operational',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return { status: 200, body: buildNexusPrismEconomicIntegrationReadinessReport(repoRoot) };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/economic-payments/qualification/audit',
      endpointClass: 'operational',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return { status: 200, body: { rows: buildNexusPrismAtlasIntegrationAudit() } };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/economic-payments/qualification/e2e',
      endpointClass: 'operational',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        const demos = runAllIntegratedDemonstrations();
        return {
          status: 200,
          body: {
            ok: demos.every((d) => d.ok),
            scenarios: demos,
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/economic-payments/qualification/adversarial',
      endpointClass: 'operational',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        const scenarios = runAdversarialScenarios();
        return {
          status: 200,
          body: {
            ok: scenarios.every((s) => s.blocked),
            scenarios,
          },
        };
      },
    },
  ]);
}