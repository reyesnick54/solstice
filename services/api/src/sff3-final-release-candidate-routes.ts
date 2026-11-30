import { join } from 'node:path';
import { ENVIRONMENT } from '@solstice/config';
import {
  SFF3_FINAL_RELEASE_CANDIDATE_CAPABILITY,
  buildSff30FinalReleaseReadinessReport,
  buildSff30FinalReleaseTruthAudit,
  buildProductionActivationGateRegistry,
  SFF3_SANDBOX_DEPLOYMENT_MANIFEST,
} from '@solstice/sovereign-financial-fabric/sff3-final-release-candidate';
import { runSff30ExecutiveDemonstrations } from './sff3-060-executive-demonstrations.ts';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';

export function createSff3FinalReleaseCandidateRoutes(options: { readonly repoRoot?: string } = {}): readonly RouteDefinition[] {
  const repoRoot = options.repoRoot ?? join(import.meta.dirname, '../../..');

  const assertSimulation = (): void => {
    if (
      ENVIRONMENT !== 'simulation' ||
      SFF3_FINAL_RELEASE_CANDIDATE_CAPABILITY.productionActivated
    ) {
      throw new PlatformApiError({
        code: 'SANDBOX_ONLY',
        message: 'SFF3-060 release candidate routes are simulation-only',
        category: 'POLICY',
        retryable: false,
        httpStatus: 403,
      });
    }
  };

  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/sff3/release-candidate/capabilities',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return { status: 200, body: SFF3_FINAL_RELEASE_CANDIDATE_CAPABILITY };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/sff3/release-candidate/truth-audit',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return { status: 200, body: buildSff30FinalReleaseTruthAudit(repoRoot) };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/sff3/release-candidate/readiness',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return { status: 200, body: buildSff30FinalReleaseReadinessReport(repoRoot) };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/sff3/release-candidate/production-gates',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return { status: 200, body: buildProductionActivationGateRegistry() };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/sff3/release-candidate/deployment-manifest',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return { status: 200, body: SFF3_SANDBOX_DEPLOYMENT_MANIFEST };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/sff3/release-candidate/qualification/executive-demos',
      endpointClass: 'sensitive',
      requiresIdempotency: true,
      handler: async () => {
        assertSimulation();
        const report = await runSff30ExecutiveDemonstrations();
        return { status: 200, body: report };
      },
    },
  ]);
}