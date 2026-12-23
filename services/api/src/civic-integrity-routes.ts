import {
  cipApiError,
  civicIntegrityExportAccessDecision,
  handleCivicIntegrityBootstrap,
  type CivicIntegrityPlatformEnvironment,
} from '@solstice/civic-integrity/api';
import {
  civicIntegrityHttpStatus,
  handleIntegrityChallenges,
  handleIntegrityClaimById,
  handleIntegrityCommitmentById,
  handleIntegrityCommitments,
  handleIntegrityEvidenceBatch,
  handleIntegrityExport,
  handleIntegrityGateDecision,
  handleIntegrityGraphEdges,
  handleIntegrityGraphNode,
  handleIntegrityMeasureBoardDecisions,
  handleIntegrityMeasureCoverage,
  handleIntegrityMeasureLenses,
  handleIntegrityMeasureSubjectDomain,
  handleIntegrityMeasureTrace,
  handleIntegrityRebuttals,
  handleIntegritySnapshotById,
  handleIntegritySourceById,
  handleIntegritySources,
  handleIntegritySubjectById,
  handleIntegritySubjects,
  type IntegrityHandlerRequest,
} from '@solstice/civic-integrity/integrity-read';
import type { SkyreyTradingProfile } from '@solstice/civic-integrity';

import type { HandlerResult, RouteDefinition, RouteHandler } from './http.ts';

export type CivicIntegrityRouteDeps = Readonly<{
  readonly platformEnvironment: CivicIntegrityPlatformEnvironment;
  readonly networkState: SkyreyTradingProfile;
  readonly liveEnv?: Readonly<Record<string, string | undefined>>;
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

function integrityPublicRoute(
  deps: CivicIntegrityRouteDeps,
  handler: (req: IntegrityHandlerRequest) => Promise<HandlerResult['body']>,
): RouteHandler {
  return async ({ ctx, query, params }) => {
    const req: IntegrityHandlerRequest = {
      requestId: ctx.requestId,
      platformEnvironment: deps.platformEnvironment,
      networkState: deps.networkState,
      query,
      params,
    };
    const body = await handler(req);
    return { status: civicIntegrityHttpStatus(body), body };
  };
}

export function createCivicIntegrityRoutes(deps: CivicIntegrityRouteDeps): readonly RouteDefinition[] {
  const resolveScopes =
    deps.resolveDeveloperScopes ??
    (async () => [] as readonly string[]);

  const publicRoute = (handler: (req: IntegrityHandlerRequest) => ReturnType<typeof handleIntegritySubjects>) =>
    Object.freeze({
      endpointClass: 'public' as const,
      requiresIdempotency: false,
      handler: integrityPublicRoute(deps, handler),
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
        const dev = developerHeaders(headers);
        const developerAuthenticated =
          dev.credentialId !== undefined && dev.secret !== undefined && dev.credentialId.length > 0;
        const grantedScopes = developerAuthenticated
          ? await resolveScopes({ credentialId: dev.credentialId, secret: dev.secret })
          : [];
        const decision = civicIntegrityExportAccessDecision({
          grantedScopes,
          developerAuthenticated,
          liveEnv: deps.liveEnv,
        });
        if (!decision.allowed) {
          const status =
            decision.code === 'AUTHENTICATION_REQUIRED'
              ? 401
              : decision.code === 'WRONG_SCOPE' || decision.code === 'LICENSE_REQUIRED'
                ? 403
                : 400;
          const code =
            decision.code === 'AUTHENTICATION_REQUIRED'
              ? 'UNAUTHENTICATED'
              : decision.code === 'WRONG_SCOPE'
                ? 'FORBIDDEN_SCOPE'
                : decision.code === 'LICENSE_REQUIRED'
                  ? 'LICENSE_REQUIRED'
                  : 'INVALID_REQUEST';
          const body = cipApiError(code, decision.code, {
            retryable: decision.code === 'LICENSE_REQUIRED',
          });
          return { status, body };
        }
        const body = await handleIntegrityExport({
          requestId: ctx.requestId,
          platformEnvironment: deps.platformEnvironment,
          networkState: deps.networkState,
          query,
          params: {},
          liveEnv: deps.liveEnv,
        });
        return { status: civicIntegrityHttpStatus(body), body };
      },
    },
    {
      method: 'GET',
      path: '/v1/integrity/subjects',
      ...publicRoute(handleIntegritySubjects),
    },
    {
      method: 'GET',
      path: '/v1/integrity/subjects/:id',
      ...publicRoute(handleIntegritySubjectById),
    },
    {
      method: 'GET',
      path: '/v1/integrity/sources',
      ...publicRoute(handleIntegritySources),
    },
    {
      method: 'GET',
      path: '/v1/integrity/sources/:id',
      ...publicRoute(handleIntegritySourceById),
    },
    {
      method: 'GET',
      path: '/v1/integrity/snapshots/:id',
      ...publicRoute(handleIntegritySnapshotById),
    },
    {
      method: 'GET',
      path: '/v1/integrity/evidence-batches/:root',
      ...publicRoute(handleIntegrityEvidenceBatch),
    },
    {
      method: 'GET',
      path: '/v1/integrity/graph/nodes/:id',
      ...publicRoute(handleIntegrityGraphNode),
    },
    {
      method: 'GET',
      path: '/v1/integrity/graph/edges',
      ...publicRoute(handleIntegrityGraphEdges),
    },
    {
      method: 'GET',
      path: '/v1/integrity/commitments',
      ...publicRoute(handleIntegrityCommitments),
    },
    {
      method: 'GET',
      path: '/v1/integrity/commitments/:id',
      ...publicRoute(handleIntegrityCommitmentById),
    },
    {
      method: 'GET',
      path: '/v1/integrity/claims/:id',
      ...publicRoute(handleIntegrityClaimById),
    },
    {
      method: 'GET',
      path: '/v1/integrity/gate-decisions/:claimId',
      ...publicRoute(handleIntegrityGateDecision),
    },
    {
      method: 'GET',
      path: '/v1/integrity/rebuttals',
      ...publicRoute(handleIntegrityRebuttals),
    },
    {
      method: 'GET',
      path: '/v1/integrity/challenges',
      ...publicRoute(handleIntegrityChallenges),
    },
    {
      method: 'GET',
      path: '/v1/integrity/measures/subjects/:subjectId/domains/:domainId',
      ...publicRoute(handleIntegrityMeasureSubjectDomain),
    },
    {
      method: 'GET',
      path: '/v1/integrity/measures/lenses',
      ...publicRoute(handleIntegrityMeasureLenses),
    },
    {
      method: 'GET',
      path: '/v1/integrity/measures/board-decisions',
      ...publicRoute(handleIntegrityMeasureBoardDecisions),
    },
    {
      method: 'GET',
      path: '/v1/integrity/measures/coverage/:subjectId/:domainId',
      ...publicRoute(handleIntegrityMeasureCoverage),
    },
    {
      method: 'GET',
      path: '/v1/integrity/measures/traces/:resultDigest',
      ...publicRoute(handleIntegrityMeasureTrace),
    },
  ]);
}