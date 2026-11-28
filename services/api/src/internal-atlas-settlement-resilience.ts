/**
 * INTERNAL-only ATLAS settlement exception and recovery console.
 */

import { FrozenClock } from '../../../packages/config/src/clock.ts';
import { asUtcInstant } from '../../../packages/domain/src/time.ts';
import { EvidenceVault } from '../../../packages/evidence/src/vault.ts';
import {
  ATLAS_SETTLEMENT_RESILIENCE_POSTURE,
  createAtlasSettlementResilienceService,
  type AtlasSettlementResilienceService,
} from '../../../packages/payments/src/atlas/settlement-resilience/index.ts';
import {
  ATLAS_LIVE_CONNECTIVITY_ENABLED,
  ATLAS_PRODUCTION_ACTIVE,
} from '../../../packages/sunrey-chain/src/atlas/types.ts';
import { PlatformApiError, type ApiErrorCode } from './errors.ts';
import type { RouteDefinition } from './http.ts';
import { assertInternalOperator } from './internal-production-gates.ts';

export type InternalAtlasSettlementResilienceOptions = {
  readonly operatorToken?: string | undefined;
  readonly service?: AtlasSettlementResilienceService;
};

function defaultService(): AtlasSettlementResilienceService {
  const clock = new FrozenClock(asUtcInstant(new Date().toISOString()));
  const vault = new EvidenceVault(clock);
  return createAtlasSettlementResilienceService({
    clock,
    vault,
    paymentPorts: {
      submit: async () => ({
        kind: 'AMBIGUOUS',
        safeErrorCode: 'SIMULATION',
        safeErrorMessage: 'simulated',
        providerOperationRef: 'sim_ref',
      }),
      query: async () => ({ kind: 'NOT_FOUND' }),
    },
  });
}

function mapError(code: string): ApiErrorCode {
  switch (code) {
    case 'NOT_FOUND':
      return 'NOT_FOUND';
    default:
      return 'VALIDATION_FAILED';
  }
}

export function createInternalAtlasSettlementResilienceRoutes(
  options: InternalAtlasSettlementResilienceOptions = {},
): readonly RouteDefinition[] {
  const svc = options.service ?? defaultService();
  const guard = (headers: Readonly<Record<string, string>>): void => {
    assertInternalOperator(headers, options.operatorToken);
  };

  return Object.freeze([
    {
      method: 'GET',
      path: '/internal/v1/atlas/settlement-resilience/console',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        guard(headers);
        const snapshot = await svc.opsConsole();
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            productionActive: ATLAS_PRODUCTION_ACTIVE,
            liveConnectivityEnabled: ATLAS_LIVE_CONNECTIVITY_ENABLED,
            posture: ATLAS_SETTLEMENT_RESILIENCE_POSTURE,
            console: snapshot,
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/internal/v1/atlas/settlement-exceptions',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        guard(headers);
        const unresolved = await svc.store.listUnresolved();
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            exceptions: unresolved,
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/internal/v1/atlas/settlement-exceptions/:exceptionId',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers, params }) => {
        guard(headers);
        const exceptionId = params.exceptionId;
        if (!exceptionId) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'exceptionId is required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        const row = await svc.store.get(exceptionId);
        if (!row) {
          throw new PlatformApiError({
            code: 'NOT_FOUND',
            message: 'settlement exception not found',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 404,
          });
        }
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            exception: row,
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/internal/v1/atlas/settlement-resilience/pause',
      endpointClass: 'internal',
      requiresIdempotency: true,
      handler: async ({ headers, body }) => {
        guard(headers);
        const payload = body as {
          scope?: { kind: string; institutionId?: string; currency?: string; providerId?: string };
          reason?: string;
        };
        if (!payload.scope?.kind || !payload.reason) {
          throw new PlatformApiError({
            code: mapError('VALIDATION'),
            message: 'scope.kind and reason are required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        const scope = payload.scope as never;
        const pause = svc.emergency.pause({
          scope,
          reason: payload.reason,
          createdAt: new Date().toISOString(),
          createdBy: 'internal_operator',
        });
        return { status: 201, body: { surface: 'INTERNAL', consumerSafe: false, pause } };
      },
    },
    {
      method: 'POST',
      path: '/internal/v1/atlas/settlement-resilience/resume',
      endpointClass: 'internal',
      requiresIdempotency: true,
      handler: async ({ headers, body }) => {
        guard(headers);
        const payload = body as { pauseId?: string };
        if (!payload.pauseId) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'pauseId is required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        const resumed = svc.emergency.resume(payload.pauseId, new Date().toISOString(), 'internal_operator');
        if (!resumed) {
          throw new PlatformApiError({
            code: 'NOT_FOUND',
            message: 'pause record not found',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 404,
          });
        }
        return { status: 200, body: { surface: 'INTERNAL', consumerSafe: false, pause: resumed } };
      },
    },
  ]);
}