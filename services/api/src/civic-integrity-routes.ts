import {
  CivicIntegrityApiService,
  cipApiError,
  civicIntegrityExportAccessDecision,
  dispatchCivicIntegrityHttp,
  buildCipApiEnvelope,
  civicEventReplayNeedsStreamScope,
  formatCivicEventsSse,
  parseCivicEventChannels,
  resolveCivicEventResume,
  type CivicEventLog,
  handleCivicIntegrityBootstrap,
  type CivicIntegrityPlatformEnvironment,
} from '@solstice/civic-integrity/api';
import {
  simulationCivicEventLog,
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
  /** Event log source; defaults to the simulation projection of fixture records. */
  readonly eventLog?: () => Promise<CivicEventLog>;
  /** Right-of-reply service; defaults to a simulation fixture service. */
  readonly rightOfReplyService?: CivicIntegrityApiService;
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
    return { status: civicIntegrityHttpStatus(body as Parameters<typeof civicIntegrityHttpStatus>[0]), body };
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
          ...(deps.liveEnv !== undefined ? { liveEnv: deps.liveEnv } : {}),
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
          const body = {
            error: cipApiError(code, decision.code, {
              retryable: decision.code === 'LICENSE_REQUIRED',
            }),
          };
          return { status, body };
        }
        const body = await handleIntegrityExport({
          requestId: ctx.requestId,
          platformEnvironment: deps.platformEnvironment,
          networkState: deps.networkState,
          query,
          params: {},
          ...(deps.liveEnv !== undefined ? { liveEnv: deps.liveEnv } : {}),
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
    ...rightOfReplyRoutes(deps),
    civicEventsRoute(deps, resolveScopes),
  ]);
}

/**
 * P9.7 civic and SkyRey event stream (AsyncAPI api/sunrey-civic-events-v1.asyncapi.yaml).
 * SSE by default; `?format=json` returns the same events in one P9.1 envelope. Resume with
 * `Last-Event-ID` or `?fromSequence=`. Replay deeper than the public window needs civic:stream.
 */
function civicEventsRoute(
  deps: CivicIntegrityRouteDeps,
  resolveScopes: NonNullable<CivicIntegrityRouteDeps['resolveDeveloperScopes']>,
): RouteDefinition {
  return Object.freeze({
    method: 'GET',
    path: '/v1/integrity/events',
    endpointClass: 'public' as const,
    requiresIdempotency: false,
    handler: async ({ headers, query }) => {
      const log: CivicEventLog = await (deps.eventLog ? deps.eventLog() : simulationCivicEventLog());
      const channels = parseCivicEventChannels(query.subscribe);
      const from = resolveCivicEventResume({
        ...(headers['last-event-id'] !== undefined ? { lastEventId: headers['last-event-id'] } : {}),
        ...(query.fromSequence !== undefined ? { fromSequence: query.fromSequence } : {}),
      });
      if (channels === 'INVALID' || from === 'INVALID') {
        return { status: 400, body: { error: cipApiError('INVALID_REQUEST', 'unknown channel or invalid resume point') } };
      }
      if (civicEventReplayNeedsStreamScope(log, from)) {
        const dev = developerHeaders(headers);
        const scopes =
          dev.credentialId !== undefined && dev.secret !== undefined
            ? await resolveScopes({ credentialId: dev.credentialId, secret: dev.secret })
            : [];
        if (!scopes.includes('civic:stream')) {
          return { status: 403, body: { error: cipApiError('FORBIDDEN_SCOPE', 'deep replay requires the civic:stream scope') } };
        }
      }
      const events = log.replay({ fromSequence: from, channels });
      if (query.format === 'json') {
        const last = events[events.length - 1];
        const body = buildCipApiEnvelope({
          data: Object.freeze({ events }),
          dataState: 'SIMULATION_FIXTURE',
          networkState: 'NOT_APPLICABLE',
          asOf: last ? last.asOf : ('1970-01-01T00:00:00.000Z' as never),
          mode: 'asPublished',
          provenance: Object.freeze({ anchorRefs: Object.freeze([]), parameterSetVersions: Object.freeze([]) }),
          labels: Object.freeze([]),
          ...(last ? { page: Object.freeze({ nextCursor: last.data.sequence }) } : {}),
        });
        return { status: 200, body: body as unknown as HandlerResult['body'] };
      }
      return {
        status: 200,
        body: null,
        rawBody: formatCivicEventsSse(events),
        contentType: 'text/event-stream; charset=utf-8',
        extraHeaders: { 'cache-control': 'no-store' },
      };
    },
  });
}

let simulationRightOfReplyService: CivicIntegrityApiService | null = null;

function rightOfReplyService(deps: CivicIntegrityRouteDeps): CivicIntegrityApiService {
  if (deps.rightOfReplyService) {
    return deps.rightOfReplyService;
  }
  simulationRightOfReplyService ??= new CivicIntegrityApiService({ tradingProfile: deps.networkState });
  return simulationRightOfReplyService;
}

/**
 * P9.4 right of reply and challenges. Handlers call fileInstitutionalRebuttal /
 * fileThirdPartyChallenge through CivicIntegrityApiService; status changes only via the gate (I5).
 */
function rightOfReplyRoutes(deps: CivicIntegrityRouteDeps): readonly RouteDefinition[] {
  const dispatch = async (
    method: 'GET' | 'POST',
    kind: 'rebuttals' | 'challenges',
    { params, query, headers, body, rawBody }: Parameters<RouteHandler>[0],
  ): Promise<HandlerResult> => {
    const claimId = encodeURIComponent(params.claimId ?? '');
    const tail = kind;
    const result = dispatchCivicIntegrityHttp(rightOfReplyService(deps), {
      method,
      path: `/v1/integrity/claims/${claimId}/${tail}`,
      query,
      body,
      ...(rawBody !== undefined && rawBody.length > 0 ? { bodyUtf8: rawBody } : {}),
      headers,
    });
    if (result === null) {
      return { status: 404, body: { error: cipApiError('NOT_FOUND', 'unknown integrity path') } };
    }
    return { status: result.status, body: result.body as HandlerResult['body'] };
  };
  const route = (method: 'GET' | 'POST', kind: 'rebuttals' | 'challenges'): RouteDefinition =>
    Object.freeze({
      method,
      path: `/v1/integrity/claims/:claimId/${kind}`,
      endpointClass: method === 'POST' ? ('sensitive' as const) : ('public' as const),
      requiresIdempotency: method === 'POST',
      handler: (input) => dispatch(method, kind, input),
    });
  return Object.freeze([
    route('GET', 'rebuttals'),
    route('GET', 'challenges'),
    route('POST', 'rebuttals'),
    route('POST', 'challenges'),
  ]);
}