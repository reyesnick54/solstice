/**
 * Platform API mount for `/api/v1/internal/helios/*`.
 * Uses the same operator dashboard port as the Consumer BFF.
 */

import type { HeliosOperatorDashboardService } from '@solstice/platform/helios/operator-dashboard';
import type { IdentityService } from '@solstice/identity';

import { PlatformApiError } from '../errors.ts';
import type { RouteDefinition } from '../http.ts';
import type { BffPrincipal } from '../consumer/ports.ts';
import { dispatchInternalHelios } from './dispatch.ts';
import { authorizeHeliosOperatorRoute, isHeliosOperatorPrincipal } from './auth.ts';

export type InternalHeliosRouteDeps = {
  readonly operatorDashboard?: HeliosOperatorDashboardService;
  readonly resolveHeliosPrincipal?: (ctx: {
    readonly authorizationHeader: string | undefined;
    readonly requestId: string;
  }) => Promise<BffPrincipal | null>;
  readonly identity?: IdentityService;
};

export function createInternalHeliosPlatformRoutes(deps: InternalHeliosRouteDeps): readonly RouteDefinition[] {
  const run = async (input: {
    readonly method: string;
    readonly path: string;
    readonly query: Readonly<Record<string, string>>;
    readonly body: unknown;
    readonly headers: Readonly<Record<string, string>>;
    readonly requestId: string;
  }): Promise<{ readonly status: number; readonly body: unknown }> => {
    if (!deps.operatorDashboard) {
      throw new PlatformApiError({
        code: 'FEATURE_UNAVAILABLE',
        message: 'HELIOS operator dashboard is not configured',
        category: 'TEMPORARY_UNAVAILABLE',
        retryable: true,
        httpStatus: 503,
      });
    }
    if (!deps.resolveHeliosPrincipal) {
      throw new PlatformApiError({
        code: 'AUTHENTICATION_REQUIRED',
        message: 'authenticated HELIOS_OPERATOR session required',
        category: 'AUTHENTICATION',
        retryable: false,
        httpStatus: 401,
      });
    }
    const principal = await deps.resolveHeliosPrincipal({
      authorizationHeader: input.headers.authorization,
      requestId: input.requestId,
    });
    if (!principal || !isHeliosOperatorPrincipal(principal)) {
      throw new PlatformApiError({
        code: 'AUTHORIZATION_DENIED',
        message: 'HELIOS_OPERATOR role required',
        category: 'AUTHORIZATION',
        retryable: false,
        httpStatus: 403,
      });
    }
    const mutation =
      input.method === 'POST' || input.method === 'PUT' || input.method === 'PATCH' || input.method === 'DELETE';
    const authFailure = authorizeHeliosOperatorRoute({
      principal,
      method: input.method,
      requestId: input.requestId,
      body: input.body,
      mutation,
      ...(deps.identity ? { identity: deps.identity } : {}),
      authorization: input.headers.authorization,
    });
    if (authFailure) {
      throw new PlatformApiError({
        code: authFailure.errorCode,
        message: authFailure.message,
        category: authFailure.category as 'AUTHENTICATION' | 'AUTHORIZATION',
        retryable: authFailure.retryable,
        httpStatus: authFailure.errorCode === 'STEP_UP_REQUIRED' ? 401 : 403,
      });
    }
    const result = dispatchInternalHelios({
      method: input.method,
      path: input.path,
      query: input.query,
      body: input.body,
      principal,
      requestId: input.requestId,
      surface: deps.operatorDashboard,
      ...(deps.identity ? { identity: deps.identity } : {}),
      authorization: input.headers.authorization,
    });
    if ('notInternalHelios' in result) {
      throw new PlatformApiError({
        code: 'NOT_FOUND',
        message: 'route not found',
        category: 'NOT_FOUND',
        retryable: false,
        httpStatus: 404,
      });
    }
    return result;
  };

  const route = (
    method: RouteDefinition['method'],
    path: string,
    requiresIdempotency: boolean,
  ): RouteDefinition =>
    Object.freeze({
      method,
      path,
      endpointClass: 'internal',
      requiresIdempotency,
      handler: async ({ params, query, body, headers, ctx }) =>
        run({
          method,
          path:
            path.includes(':mandateId') && params.mandateId
              ? `/api/v1/internal/helios/mandates/${params.mandateId}/approve`
              : path,
          query,
          body,
          headers,
          requestId: ctx.requestId,
        }),
    });

  return Object.freeze([
    route('GET', '/api/v1/internal/helios/status', false),
    route('GET', '/api/v1/internal/helios/portfolio', false),
    route('GET', '/api/v1/internal/helios/orders', false),
    route('GET', '/api/v1/internal/helios/fills', false),
    route('GET', '/api/v1/internal/helios/strategies', false),
    route('GET', '/api/v1/internal/helios/research', false),
    route('POST', '/api/v1/internal/helios/kill', true),
    route('POST', '/api/v1/internal/helios/rearm', true),
    route('POST', '/api/v1/internal/helios/mandates/:mandateId/approve', true),
  ]);
}