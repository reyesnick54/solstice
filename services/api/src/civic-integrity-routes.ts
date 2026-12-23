import {
  cipApiError,
  CivicIntegrityApiService,
  civicIntegrityExportAccessDecision,
  handleCivicIntegrityBootstrap,
  type CivicIntegrityPlatformEnvironment,
} from '@solstice/civic-integrity/api';
import type { SkyreyTradingProfile } from '@solstice/civic-integrity';

import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';

export type CivicIntegrityRouteDeps = Readonly<{
  readonly platformEnvironment: CivicIntegrityPlatformEnvironment;
  readonly networkState: SkyreyTradingProfile;
  readonly civicIntegrityService?: CivicIntegrityApiService;
  readonly resolveDeveloperScopes?: (input: {
    readonly credentialId: string | undefined;
    readonly secret: string | undefined;
  }) => Promise<readonly string[]>;
}>;

function developerHeaders(headers: Readonly<Record<string, string>>): {
  readonly credentialId?: string;
  readonly secret?: string;
} {
  const credentialId = headers['x-sunrey-developer-key'] ?? headers['X-SunRey-Developer-Key'];
  const secret = headers['x-sunrey-developer-secret'] ?? headers['X-SunRey-Developer-Secret'];
  return Object.freeze({
    ...(credentialId !== undefined ? { credentialId } : {}),
    ...(secret !== undefined ? { secret } : {}),
  });
}

export function createCivicIntegrityRoutes(deps: CivicIntegrityRouteDeps): readonly RouteDefinition[] {
  const resolveScopes =
    deps.resolveDeveloperScopes ??
    (async () => [] as readonly string[]);
  const civic =
    deps.civicIntegrityService ??
    new CivicIntegrityApiService({
      tradingProfile: deps.networkState,
    });

  return Object.freeze([
    {
      method: 'GET',
      path: '/v1/integrity/bootstrap',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async ({ ctx, query }) => {
        const asOf = query.asOf;
        const envelope = handleCivicIntegrityBootstrap({
          requestId: ctx.requestId,
          platformEnvironment: deps.platformEnvironment,
          networkState: deps.networkState,
          ...(asOf !== undefined ? { asOf: asOf as never } : {}),
        });
        return { status: 200, body: envelope };
      },
    },
    {
      method: 'GET',
      path: '/v1/integrity/export',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ ctx, headers, query }) => {
        if (!query.asOf) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: 'asOf is required',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        const dev = developerHeaders(headers);
        const developerAuthenticated =
          dev.credentialId !== undefined && dev.secret !== undefined && dev.credentialId.length > 0;
        const grantedScopes = developerAuthenticated
          ? await resolveScopes({ credentialId: dev.credentialId, secret: dev.secret })
          : [];
        const decision = civicIntegrityExportAccessDecision({
          grantedScopes,
          developerAuthenticated,
        });
        if (!decision.allowed) {
          const status =
            decision.code === 'AUTHENTICATION_REQUIRED'
              ? 401
              : decision.code === 'WRONG_SCOPE' || decision.code === 'LICENSE_REQUIRED'
                ? 403
                : 400;
          const body = cipApiError(
            decision.code === 'AUTHENTICATION_REQUIRED'
              ? 'UNAUTHENTICATED'
              : decision.code === 'WRONG_SCOPE'
                ? 'FORBIDDEN_SCOPE'
                : decision.code === 'LICENSE_REQUIRED'
                  ? 'LICENSE_REQUIRED'
                  : 'INVALID_REQUEST',
            decision.code,
            { retryable: decision.code === 'LICENSE_REQUIRED' },
          );
          return { status, body };
        }
        return {
          status: 501,
          body: cipApiError('INVALID_REQUEST', 'export stream not yet available', { retryable: false }),
        };
      },
    },
    {
      method: 'GET',
      path: '/v1/integrity/claims/:claimId',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async ({ params, query }) => {
        const asOfUtc = civic.parseAsOf(query.asOf);
        const result = civic.getClaim(params.claimId ?? '', asOfUtc);
        return { status: result.status, body: result.ok ? result.body : result.body };
      },
    },
    {
      method: 'GET',
      path: '/v1/integrity/claims/:claimId/rebuttals',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async ({ params, query }) => {
        const asOfUtc = civic.parseAsOf(query.asOf);
        const result = civic.getRebuttals(params.claimId ?? '', asOfUtc);
        return { status: result.status, body: result.ok ? result.body : result.body };
      },
    },
    {
      method: 'GET',
      path: '/v1/integrity/claims/:claimId/challenges',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async ({ params, query }) => {
        const asOfUtc = civic.parseAsOf(query.asOf);
        const result = civic.getChallenges(params.claimId ?? '', asOfUtc);
        return { status: result.status, body: result.ok ? result.body : result.body };
      },
    },
  ]);
}