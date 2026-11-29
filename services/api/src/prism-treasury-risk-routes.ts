/**
 * PRISM treasury risk dashboard (simulation).
 */

import {
  PrismTreasuryExposureEngine,
  buildPrismSff3019To030QualificationReport,
  fixtureBaselineObligations,
  fixtureCustomerObligations,
  fixtureExposureLimits,
  fixtureExposureLines,
  serializeTreasuryRiskDashboardForApi,
  SFF3_030_FIXTURE_AS_OF,
} from '../../../packages/payments/src/prism/treasury-exposure/index.ts';
import { ENVIRONMENT } from '../../../packages/config/src/flags.ts';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';
import { join } from 'node:path';

const engine = new PrismTreasuryExposureEngine();

export function createPrismTreasuryRiskRoutes(repoRoot = join(import.meta.dirname, '../../..')): readonly RouteDefinition[] {
  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/prism/treasury-risk/dashboard',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        if (ENVIRONMENT !== 'simulation') {
          throw new PlatformApiError({
            code: 'ENVIRONMENT_BLOCKED',
            message: 'PRISM treasury risk dashboard is simulation-only',
            category: 'POLICY',
            retryable: false,
            httpStatus: 403,
          });
        }
        const run = engine.run({
          lines: fixtureExposureLines(),
          customer: fixtureCustomerObligations(),
          limits: fixtureExposureLimits(),
          baselineObligations: fixtureBaselineObligations(),
          eligibleNativeLiquidityFiatMinor: 1_000_000_00n,
          baselineNativeSaleDemandFiatMinor: 450_000_00n,
          lossBudgetMinor: 250_000_00n,
          asOf: SFF3_030_FIXTURE_AS_OF,
          evidenceFreshnessMs: 60_000,
          mitigationExpiresAt: '2026-11-30T04:00:00.000Z',
        });
        return {
          status: 200,
          body: serializeTreasuryRiskDashboardForApi(run.dashboard),
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/prism/treasury-risk/qualification/sff3-019-030',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: buildPrismSff3019To030QualificationReport(repoRoot),
      }),
    },
  ]);
}