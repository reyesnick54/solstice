/**
 * Internal read-only ATLAS Cryptographic Ledger Twin surfaces.
 * Not part of the Consumer BFF. Does not authorize payments or mutate ledger state.
 */

import { FrozenClock } from '../../../packages/config/src/clock.ts';
import { asUtcInstant } from '../../../packages/domain/src/time.ts';
import {
  asPseudonymousAccountRef,
  asTenantId,
  createCryptographicLedgerTwinService,
  readAccountFreshness,
  readConflictingObservations,
  readCurrentVerifiedState,
  readEvidenceReferences,
  readStateHistory,
} from '../../../packages/treasury/src/atlas/index.ts';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';
import { assertInternalOperator } from './internal-production-gates.ts';

export type InternalAtlasLedgerTwinOptions = {
  readonly operatorToken?: string | undefined;
};

const demoClock = new FrozenClock(asUtcInstant('2026-11-28T12:00:00.000Z'));
const demoService = createCryptographicLedgerTwinService({ clock: demoClock });

export function createInternalAtlasLedgerTwinRoutes(
  options: InternalAtlasLedgerTwinOptions = {},
): readonly RouteDefinition[] {
  const guard = (headers: Readonly<Record<string, string>>): void => {
    assertInternalOperator(headers, options.operatorToken);
  };

  const resolveTenant = (query: Record<string, string | undefined>): ReturnType<typeof asTenantId> => {
    const tenantId = query.tenantId;
    if (!tenantId) {
      throw new PlatformApiError({
        code: 'VALIDATION_FAILED',
        message: 'tenantId query parameter is required',
        category: 'VALIDATION',
        retryable: false,
        httpStatus: 400,
      });
    }
    return asTenantId(tenantId);
  };

  return Object.freeze([
    {
      method: 'GET',
      path: '/internal/v1/atlas/ledger-twin/accounts',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers, query }) => {
        guard(headers);
        const tenantId = resolveTenant(query);
        const ctx = { authorizedTenantId: tenantId };
        const ref = query.accountRef ? asPseudonymousAccountRef(query.accountRef) : undefined;
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            authoritativeLedger: false,
            executableBalance: false,
            projection: readCurrentVerifiedState(demoService.store, ctx, tenantId, ref),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/internal/v1/atlas/ledger-twin/history',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers, query }) => {
        guard(headers);
        const tenantId = resolveTenant(query);
        const accountRef = query.accountRef;
        if (!accountRef) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'accountRef query parameter is required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        const ctx = { authorizedTenantId: tenantId };
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            history: readStateHistory(demoService.store, ctx, tenantId, asPseudonymousAccountRef(accountRef)),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/internal/v1/atlas/ledger-twin/freshness',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers, query }) => {
        guard(headers);
        const tenantId = resolveTenant(query);
        const accountRef = query.accountRef;
        if (!accountRef) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'accountRef query parameter is required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        const ctx = { authorizedTenantId: tenantId };
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            freshness: readAccountFreshness(
              demoService.store,
              ctx,
              tenantId,
              asPseudonymousAccountRef(accountRef),
            ),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/internal/v1/atlas/ledger-twin/conflicts',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers, query }) => {
        guard(headers);
        const tenantId = resolveTenant(query);
        const ctx = { authorizedTenantId: tenantId };
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            conflicts: readConflictingObservations(demoService.store, ctx, tenantId),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/internal/v1/atlas/ledger-twin/evidence',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers, query }) => {
        guard(headers);
        const tenantId = resolveTenant(query);
        const ctx = { authorizedTenantId: tenantId };
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            evidence: readEvidenceReferences(demoService.store, ctx, tenantId),
          },
        };
      },
    },
  ]);
}