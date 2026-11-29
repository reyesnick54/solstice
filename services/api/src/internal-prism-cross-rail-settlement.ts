/**
 * INTERNAL-only PRISM cross-rail settlement exposure dashboard.
 */

import { FrozenClock } from '../../../packages/config/src/clock.ts';
import { asUtcInstant } from '../../../packages/domain/src/time.ts';
import { EvidenceVault } from '../../../packages/evidence/src/vault.ts';
import {
  PRISM_CROSS_RAIL_SETTLEMENT_CAPABILITY,
  PRISM_CROSS_RAIL_SETTLEMENT_POSTURE,
  createPrismCrossRailSettlementService,
  type PrismCrossRailSettlementService,
} from '../../../packages/payments/src/prism-cross-rail-settlement/index.ts';
import { PlatformApiError, type ApiErrorCode } from './errors.ts';
import type { RouteDefinition } from './http.ts';
import { assertInternalOperator } from './internal-production-gates.ts';

export type InternalPrismCrossRailSettlementOptions = {
  readonly operatorToken?: string | undefined;
  readonly service?: PrismCrossRailSettlementService;
};

function defaultService(): PrismCrossRailSettlementService {
  const clock = new FrozenClock(asUtcInstant(new Date().toISOString()));
  const vault = new EvidenceVault(clock);
  return createPrismCrossRailSettlementService({ clock, vault });
}

function mapError(code: string): ApiErrorCode {
  switch (code) {
    case 'NOT_FOUND':
      return 'NOT_FOUND';
    default:
      return 'VALIDATION_FAILED';
  }
}

export function createInternalPrismCrossRailSettlementRoutes(
  options: InternalPrismCrossRailSettlementOptions = {},
): readonly RouteDefinition[] {
  const svc = options.service ?? defaultService();
  const guard = (headers: Readonly<Record<string, string>>): void => {
    assertInternalOperator(headers, options.operatorToken);
  };

  return Object.freeze([
    {
      method: 'GET',
      path: '/internal/v1/prism/cross-rail-settlement/dashboard',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        guard(headers);
        const dashboard = svc.dashboard();
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            capability: PRISM_CROSS_RAIL_SETTLEMENT_CAPABILITY,
            posture: PRISM_CROSS_RAIL_SETTLEMENT_POSTURE,
            dashboard,
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/internal/v1/prism/cross-rail-settlement/suspensions',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        guard(headers);
        return {
          status: 200,
          body: {
            suspensions: svc.suspensions.list(),
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/internal/v1/prism/cross-rail-settlement/suspend',
      endpointClass: 'internal',
      requiresIdempotency: true,
      handler: async ({ headers, body }) => {
        guard(headers);
        const payload = body as {
          readonly suspensionId?: string;
          readonly scope?: string;
          readonly scopeKey?: string;
          readonly reason?: string;
        };
        if (!payload.suspensionId || !payload.scope || !payload.scopeKey || !payload.reason) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'missing suspension fields',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        try {
          const record = svc.suspensions.suspend({
            suspensionId: payload.suspensionId,
            scope: payload.scope as never,
            scopeKey: payload.scopeKey,
            reason: payload.reason,
            clock: new FrozenClock(asUtcInstant(new Date().toISOString())),
          });
          return { status: 200, body: { record } };
        } catch (err) {
          throw new PlatformApiError({
            code: mapError('VALIDATION_FAILED'),
            message: String(err),
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
      },
    },
  ]);
}