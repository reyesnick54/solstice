/**
 * ATLAS-PRISM unified institutional integration APIs (simulation).
 */

import { join } from 'node:path';
import { ENVIRONMENT } from '../../../packages/config/src/flags.ts';
import {
  ATLAS_PRISM_INTEGRATION_RC_CAPABILITY,
  buildAtlasPrismInstitutionalReleaseCandidateReadinessReport,
  buildAtlasPrismIntegrationTruthAudit,
  buildAtlasPrismTechnicalIntegrationReport,
} from '@solstice/payments/atlas-prism-institutional-release-candidate';
import { runIntegratedAtlasPrismDemonstrations } from './atlas-prism-integration-e2e.ts';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';

export function createAtlasPrismIntegrationRoutes(options: { readonly repoRoot?: string } = {}): readonly RouteDefinition[] {
  const repoRoot = options.repoRoot ?? join(import.meta.dirname, '../../..');

  const assertSimulation = (): void => {
    if (ENVIRONMENT !== 'simulation' || ATLAS_PRISM_INTEGRATION_RC_CAPABILITY.productionActivated) {
      throw new PlatformApiError({
        code: 'SANDBOX_ONLY',
        message: 'ATLAS-PRISM integration RC routes are simulation-only',
        category: 'POLICY',
        retryable: false,
        httpStatus: 403,
      });
    }
  };

  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/institutional/integration/capabilities',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return {
          status: 200,
          body: ATLAS_PRISM_INTEGRATION_RC_CAPABILITY,
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/institutional/integration/truth-audit',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return { status: 200, body: buildAtlasPrismIntegrationTruthAudit(repoRoot) };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/institutional/integration/readiness',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return {
          status: 200,
          body: buildAtlasPrismInstitutionalReleaseCandidateReadinessReport(repoRoot),
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/institutional/integration/report',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return { status: 200, body: buildAtlasPrismTechnicalIntegrationReport(repoRoot) };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/institutional/integration/qualification/e2e',
      endpointClass: 'sensitive',
      requiresIdempotency: true,
      handler: async () => {
        assertSimulation();
        const report = await runIntegratedAtlasPrismDemonstrations();
        return { status: 200, body: report };
      },
    },
  ]);
}