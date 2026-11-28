/**
 * Institution-facing ATLAS API (simulation / release candidate).
 */

import { createAtlasHarness } from '../../../packages/sunrey-chain/src/atlas/harness.ts';
import {
  ATLAS_LIVE_CONNECTIVITY_ENABLED,
  ATLAS_PRODUCTION_ACTIVE,
} from '../../../packages/sunrey-chain/src/atlas/types.ts';
import {
  parseInstitutionSandboxAuthorization,
  sandboxTokenForInstitution,
} from '../../../packages/sunrey-chain/src/atlas/release-candidate/index.ts';
import { buildAtlasReleaseCandidateReadinessReport } from '../../../packages/sunrey-chain/src/atlas/release-candidate/readiness-report.ts';
import {
  createAtlasReleaseCandidateRuntime,
  issueAtlasSettlementCertificate,
  verifyAtlasSettlementCertificate,
} from '../../../packages/treasury/src/atlas/release-candidate/index.ts';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';

export type AtlasInstitutionalRoutesOptions = {
  readonly harness?: ReturnType<typeof createAtlasHarness>;
};

function requireInstitutionAuth(
  headers: Readonly<Record<string, string>>,
  institutionId: string,
): void {
  const parsed = parseInstitutionSandboxAuthorization(
    headers.authorization ?? headers.Authorization,
    institutionId,
    sandboxTokenForInstitution,
  );
  if (!parsed) {
    throw new PlatformApiError({
      code: 'AUTHENTICATION_REQUIRED',
      message: 'valid institution sandbox bearer token required',
      category: 'AUTHENTICATION',
      retryable: false,
      httpStatus: 401,
    });
  }
}

export function createAtlasInstitutionalRoutes(options: AtlasInstitutionalRoutesOptions = {}): readonly RouteDefinition[] {
  const harness = options.harness ?? createAtlasHarness();
  const runtime = createAtlasReleaseCandidateRuntime(harness);
  const gateway = harness.gateway;

  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/atlas/capabilities',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        const institutionId = headers['x-atlas-institution-id'] ?? headers['X-Atlas-Institution-Id'];
        if (typeof institutionId !== 'string') {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'X-Atlas-Institution-Id header is required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        requireInstitutionAuth(headers, institutionId);
        const health = await gateway.getInstitutionHealth(institutionId, 'api-capabilities');
        if (!health.ok) {
          throw new PlatformApiError({
            code: 'PROVIDER_UNAVAILABLE',
            message: health.error.message,
            category: 'PROVIDER',
            retryable: true,
            httpStatus: 502,
          });
        }
        return {
          status: 200,
          body: {
            institutionId,
            productionActive: ATLAS_PRODUCTION_ACTIVE,
            liveConnectivityEnabled: ATLAS_LIVE_CONNECTIVITY_ENABLED,
            capabilities: Object.freeze(
              (Object.entries(health.value.manifest.capabilities) as ReadonlyArray<
                [string, { readonly enabled: boolean }]
              >)
                .filter(([, entry]) => entry.enabled)
                .map(([capability]) => capability),
            ),
            adapterHealth: health.value.adapterHealth,
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/atlas/institutions/:institutionId/accounts/:accountId/balance',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ headers, params, query, ctx }) => {
        const institutionId = params.institutionId;
        const accountId = params.accountId;
        if (!institutionId || !accountId) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'institutionId and accountId are required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        requireInstitutionAuth(headers, institutionId);
        const currency = typeof query.currency === 'string' ? query.currency : 'USD';
        const balance = await gateway.getAvailableBalance(
          institutionId,
          { institutionId, accountId, currency },
          ctx.correlationId,
        );
        if (!balance.ok) {
          throw new PlatformApiError({
            code: 'PROVIDER_UNAVAILABLE',
            message: balance.error.message,
            category: 'PROVIDER',
            retryable: balance.error.code === 'PROVIDER_UNAVAILABLE',
            httpStatus: balance.error.code === 'TENANT_ISOLATION_VIOLATION' ? 403 : 502,
          });
        }
        return {
          status: 200,
          body: {
            ...balance.value,
            ledgerBalanceMinorUnits: balance.value.ledgerBalanceMinorUnits.toString(),
            availableBalanceMinorUnits: balance.value.availableBalanceMinorUnits.toString(),
            holdsMinorUnits: balance.value.holdsMinorUnits.toString(),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/atlas/institutions/:institutionId/settlements/:settlementId',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ headers, params }) => {
        const institutionId = params.institutionId;
        const settlementId = params.settlementId;
        if (!institutionId || !settlementId) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'institutionId and settlementId are required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        requireInstitutionAuth(headers, institutionId);
        const record = runtime.settlements.get(settlementId);
        if (!record || record.institutionId !== institutionId) {
          throw new PlatformApiError({
            code: 'NOT_FOUND',
            message: 'settlement not found',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 404,
          });
        }
        return { status: 200, body: record };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/atlas/institutions/:institutionId/settlements/certificates/verify',
      endpointClass: 'sensitive',
      requiresIdempotency: true,
      handler: async ({ headers, params, body }) => {
        const institutionId = params.institutionId;
        if (!institutionId) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'institutionId is required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        requireInstitutionAuth(headers, institutionId);
        const payload = body as {
          certificate: ReturnType<typeof issueAtlasSettlementCertificate>;
          input: Parameters<typeof verifyAtlasSettlementCertificate>[1];
        };
        const verified = verifyAtlasSettlementCertificate(payload.certificate, payload.input);
        return { status: 200, body: { verified, institutionId } };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/atlas/metrics',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        const institutionId = headers['x-atlas-institution-id'] ?? headers['X-Atlas-Institution-Id'];
        if (typeof institutionId !== 'string') {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'X-Atlas-Institution-Id header is required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        requireInstitutionAuth(headers, institutionId);
        const metrics = runtime.metrics.snapshot();
        return {
          status: 200,
          body: {
            institutionId,
            ...metrics,
            settlementVolumeMinorUnits: metrics.settlementVolumeMinorUnits.toString(),
            liquidityExposureMinorUnits: metrics.liquidityExposureMinorUnits.toString(),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/internal/v1/atlas/release-candidate/readiness',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: buildAtlasReleaseCandidateReadinessReport(runtime.metrics.snapshot()),
      }),
    },
  ]);
}