import { authFromDeveloperKey, CivicPlatformApiError } from './access.ts';
import { CIVIC_PLATFORM_OPERATIONS } from './contract-routes.ts';
import {
  getBoardDecisions,
  getClaim,
  getClaimDossier,
  getGraphSnapshot,
  getLensCatalog,
  getMeta,
  getSubject,
  getVerificationEpoch,
  listClaims,
  listMeasuresForSubject,
  listSources,
  listSourceVersions,
  listSubjects,
  listVerificationEpochs,
  postBallotCommit,
  postBallotReveal,
  postInstitutionalRebuttal,
  requestParticipationToken,
  type CivicHandlerDeps,
} from './handlers.ts';

export type CivicHttpRequest = Readonly<{
  readonly method: string;
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
}>;

export type CivicHttpResponse = Readonly<{
  readonly status: number;
  readonly body: unknown;
  readonly contentType?: string;
  readonly rawBody?: string;
}>;

function developerKey(headers: Readonly<Record<string, string>>): string | undefined {
  return headers['x-sunrey-developer-key'] ?? headers['X-SunRey-Developer-Key'];
}

export function matchCivicOperation(method: string, path: string) {
  for (const operation of CIVIC_PLATFORM_OPERATIONS) {
    if (operation.method !== method.toUpperCase()) {
      continue;
    }
    const patternParts = operation.path.split('/').filter(Boolean);
    const pathParts = path.split('/').filter(Boolean);
    if (patternParts.length !== pathParts.length) {
      continue;
    }
    const params: Record<string, string> = {};
    let matched = true;
    for (let i = 0; i < patternParts.length; i += 1) {
      const expected = patternParts[i] ?? '';
      const actual = pathParts[i] ?? '';
      if (expected.startsWith('{') && expected.endsWith('}')) {
        params[expected.slice(1, -1)] = decodeURIComponent(actual);
        continue;
      }
      if (expected !== actual) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return Object.freeze({ operation, params });
    }
  }
  return null;
}

export async function dispatchCivicHttp(deps: CivicHandlerDeps, request: CivicHttpRequest): Promise<CivicHttpResponse> {
  const matched = matchCivicOperation(request.method, request.path);
  if (!matched) {
    throw new CivicPlatformApiError({ code: 'NOT_FOUND', message: 'civic route not found', httpStatus: 404 });
  }
  const auth = authFromDeveloperKey(developerKey(request.headers));
  const { operation, params } = matched;

  try {
    switch (operation.operationId) {
      case 'getCivicMeta':
        return { status: 200, body: getMeta(deps, auth) };
      case 'listCivicSubjects':
        return { status: 200, body: listSubjects(deps, auth, request.query) };
      case 'getCivicSubject':
        return { status: 200, body: getSubject(deps, auth, params.subjectId ?? '', request.query) };
      case 'listCivicClaims':
        return { status: 200, body: listClaims(deps, auth, request.query) };
      case 'getCivicClaim':
        return { status: 200, body: getClaim(deps, auth, params.claimId ?? '', request.query) };
      case 'getCivicClaimDossier':
        return { status: 200, body: getClaimDossier(deps, auth, params.claimId ?? '', request.query) };
      case 'getCivicGraphSnapshot':
        return { status: 200, body: getGraphSnapshot(deps, auth, request.query) };
      case 'listCivicSources':
        return { status: 200, body: listSources(deps, auth, request.query) };
      case 'listCivicSourceVersions':
        return { status: 200, body: listSourceVersions(deps, auth, params.sourceId ?? '', request.query) };
      case 'listCivicVerificationEpochs':
        return { status: 200, body: listVerificationEpochs(deps, auth, request.query) };
      case 'getCivicVerificationEpoch':
        return { status: 200, body: getVerificationEpoch(deps, auth, params.epochId ?? '', request.query) };
      case 'listCivicMeasuresForSubject':
        return { status: 200, body: listMeasuresForSubject(deps, auth, params.subjectId ?? '', request.query) };
      case 'getCivicLensCatalog':
        return { status: 200, body: getLensCatalog(deps, auth, request.query) };
      case 'getCivicBoardDecisions':
        return { status: 200, body: getBoardDecisions(deps, auth, request.query) };
      case 'postCivicInstitutionalRebuttal':
        return { status: 200, body: postInstitutionalRebuttal(deps, auth, request.body) };
      case 'requestVerifierParticipationToken':
        return { status: 200, body: requestParticipationToken(deps, auth, request.body) };
      case 'commitVerifierBallot':
        return { status: 200, body: await postBallotCommit(deps, auth, request.body) };
      case 'revealVerifierBallot':
        return { status: 200, body: await postBallotReveal(deps, auth, request.body) };
      case 'streamCivicEvents': {
        const { civicEventsSseFixture } = await import('./handlers.ts');
        return {
          status: 200,
          contentType: 'text/event-stream',
          rawBody: civicEventsSseFixture(deps),
          body: null,
        };
      }
      default:
        throw new CivicPlatformApiError({ code: 'NOT_FOUND', message: 'operation not implemented', httpStatus: 404 });
    }
  } catch (error) {
    if (error instanceof CivicPlatformApiError) {
      return { status: error.httpStatus, body: error.toBody() };
    }
    throw error;
  }
}