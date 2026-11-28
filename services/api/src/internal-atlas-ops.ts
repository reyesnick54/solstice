/**
 * INTERNAL-only ATLAS institutional onboarding and read surfaces.
 */

import { createAtlasHarness } from '../../../packages/sunrey-chain/src/atlas/harness.ts';
import type { RegisterInstitutionInput } from '../../../packages/sunrey-chain/src/atlas/registry.ts';
import {
  ATLAS_LIVE_CONNECTIVITY_ENABLED,
  ATLAS_PRODUCTION_ACTIVE,
} from '../../../packages/sunrey-chain/src/atlas/types.ts';
import { PlatformApiError, type ApiErrorCode } from './errors.ts';
import type { RouteDefinition } from './http.ts';
import { assertInternalOperator } from './internal-production-gates.ts';

export type InternalAtlasOpsOptions = {
  readonly operatorToken?: string | undefined;
  readonly harness?: ReturnType<typeof createAtlasHarness>;
};

export function createDefaultAtlasHarness(): ReturnType<typeof createAtlasHarness> {
  return createAtlasHarness();
}

function mapAtlasErrorToApiCode(code: string): ApiErrorCode {
  switch (code) {
    case 'INSTITUTION_NOT_FOUND':
      return 'NOT_FOUND';
    case 'TENANT_ISOLATION_VIOLATION':
      return 'AUTHORIZATION_DENIED';
    case 'RATE_LIMITED':
      return 'RATE_LIMITED';
    case 'PROVIDER_TIMEOUT':
      return 'REQUEST_TIMEOUT';
    case 'PROVIDER_UNAVAILABLE':
    case 'PROVIDER_CIRCUIT_OPEN':
      return 'PROVIDER_UNAVAILABLE';
    case 'LIVE_ACTIVATION_FORBIDDEN':
      return 'SANDBOX_ONLY';
    default:
      return 'VALIDATION_FAILED';
  }
}

export function createInternalAtlasOpsRoutes(options: InternalAtlasOpsOptions = {}): readonly RouteDefinition[] {
  const harness = options.harness ?? createDefaultAtlasHarness();
  const gateway = harness.gateway;
  const guard = (headers: Readonly<Record<string, string>>): void => {
    assertInternalOperator(headers, options.operatorToken);
  };

  return Object.freeze([
    {
      method: 'GET',
      path: '/internal/v1/atlas/institutions',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        guard(headers);
        const list = gateway.registry().list();
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            productionActive: ATLAS_PRODUCTION_ACTIVE,
            liveConnectivityEnabled: ATLAS_LIVE_CONNECTIVITY_ENABLED,
            institutions: list.map((row) => ({
              institutionId: row.institutionId,
              displayName: row.displayName,
              operationalStatus: row.operationalStatus,
              securityQualificationStatus: row.securityQualificationStatus,
              permittedCapabilities: row.permittedCapabilities,
              activationPolicy: row.activationPolicy,
            })),
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/internal/v1/atlas/institutions',
      endpointClass: 'internal',
      requiresIdempotency: true,
      handler: async ({ headers, body, ctx }) => {
        guard(headers);
        const payload = body as RegisterInstitutionInput;
        if (!payload.institutionId || !payload.legalEntityId) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'institutionId and legalEntityId are required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        const registered = gateway.onboardInstitution(
          { ...payload, nowUtc: new Date().toISOString() },
          ctx.correlationId,
        );
        if (!registered.ok) {
          throw new PlatformApiError({
            code: mapAtlasErrorToApiCode(registered.error.code),
            message: registered.error.message,
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        return {
          status: 201,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            institution: registered.value,
            liveCapabilitiesActivated: false,
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/internal/v1/atlas/institutions/:institutionId/qualify',
      endpointClass: 'internal',
      requiresIdempotency: true,
      handler: async ({ headers, params, ctx }) => {
        guard(headers);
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
        const qualified = gateway.qualifyInstitution(institutionId, ctx.correlationId);
        if (!qualified.ok) {
          throw new PlatformApiError({
            code: mapAtlasErrorToApiCode(qualified.error.code),
            message: qualified.error.message,
            category: 'VALIDATION',
            retryable: false,
            httpStatus: qualified.error.code === 'INSTITUTION_NOT_FOUND' ? 404 : 400,
          });
        }
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            institution: qualified.value,
            liveCapabilitiesActivated: false,
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/internal/v1/atlas/institutions/:institutionId/accounts/:accountId/balance',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers, params, query, ctx }) => {
        guard(headers);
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
        const currency = typeof query.currency === 'string' ? query.currency : 'USD';
        const balance = await gateway.getAvailableBalance(
          institutionId,
          {
            institutionId,
            accountId,
            currency,
          },
          ctx.correlationId,
        );
        if (!balance.ok) {
          throw new PlatformApiError({
            code: mapAtlasErrorToApiCode(balance.error.code),
            message: balance.error.message,
            category: 'PROVIDER',
            retryable: balance.error.code === 'PROVIDER_UNAVAILABLE' || balance.error.code === 'PROVIDER_TIMEOUT',
            httpStatus: balance.error.code === 'TENANT_ISOLATION_VIOLATION' ? 403 : 502,
          });
        }
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            balance: {
              ...balance.value,
              ledgerBalanceMinorUnits: balance.value.ledgerBalanceMinorUnits.toString(),
              availableBalanceMinorUnits: balance.value.availableBalanceMinorUnits.toString(),
              holdsMinorUnits: balance.value.holdsMinorUnits.toString(),
            },
          },
        };
      },
    },
  ]);
}