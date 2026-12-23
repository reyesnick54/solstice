import { canonicalizeCegUtcInstant } from '../graph/canonical-instant.ts';
import type { CivicIntegrityApiService } from './service.ts';

export type IntegrityGatewayDispatchInput = Readonly<{
  readonly method: string;
  readonly path: string;
  readonly query: Record<string, string>;
  readonly body: unknown;
  readonly bodyUtf8?: string;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
}>;

export type IntegrityGatewayDispatchResult = Readonly<{
  readonly kind: 'json';
  readonly status: number;
  readonly body: unknown;
}>;

function civicJson(status: number, body: unknown): IntegrityGatewayDispatchResult {
  return Object.freeze({ kind: 'json', status, body });
}

function headerOne(headers: Readonly<Record<string, string | string[] | undefined>>, name: string): string | undefined {
  const value = headers[name];
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function splitIntegrityClaimPath(path: string): { readonly claimId: string; readonly tail: 'claim' | 'rebuttals' | 'challenges' } | null {
  const prefix = '/v1/integrity/claims/';
  if (!path.startsWith(prefix)) {
    return null;
  }
  const rest = path.slice(prefix.length);
  if (rest.length === 0) {
    return null;
  }
  const segments = rest.split('/');
  const claimId = segments[0];
  if (claimId === undefined || claimId.length === 0) {
    return null;
  }
  if (segments.length === 1) {
    return { claimId: decodeURIComponent(claimId), tail: 'claim' };
  }
  if (segments.length === 2 && segments[1] === 'rebuttals') {
    return { claimId: decodeURIComponent(claimId), tail: 'rebuttals' };
  }
  if (segments.length === 2 && segments[1] === 'challenges') {
    return { claimId: decodeURIComponent(claimId), tail: 'challenges' };
  }
  return null;
}

export function dispatchCivicIntegrityHttp(
  civic: CivicIntegrityApiService,
  input: IntegrityGatewayDispatchInput,
): IntegrityGatewayDispatchResult | null {
  const asOfUtc = civic.parseAsOf(input.query.asOf);
  const parsedPath = splitIntegrityClaimPath(input.path);
  if (parsedPath === null) {
    return input.path.startsWith('/v1/integrity/') ? civicJson(404, { error: 'NOT_FOUND', message: 'unknown integrity path' }) : null;
  }

  if (input.method === 'GET' && parsedPath.tail === 'claim') {
    const result = civic.getClaim(parsedPath.claimId, asOfUtc);
    return civicJson(result.status, result.ok ? result.body : result.body);
  }
  if (input.method === 'GET' && parsedPath.tail === 'rebuttals') {
    const result = civic.getRebuttals(parsedPath.claimId, asOfUtc);
    return civicJson(result.status, result.ok ? result.body : result.body);
  }
  if (input.method === 'GET' && parsedPath.tail === 'challenges') {
    const result = civic.getChallenges(parsedPath.claimId, asOfUtc);
    return civicJson(result.status, result.ok ? result.body : result.body);
  }

  if (input.method === 'POST') {
    const bodyUtf8 = input.bodyUtf8 ?? JSON.stringify(input.body ?? {});
    const idempotencyKey = headerOne(input.headers, 'idempotency-key');
    if (parsedPath.tail === 'rebuttals') {
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return civicJson(400, { error: 'VALIDATION_FAILED', message: 'Idempotency-Key required' });
      }
      const subjectId = headerOne(input.headers, 'x-civic-subject-id');
      const representativeKeyId = headerOne(input.headers, 'x-civic-representative-key-id');
      const signedAtUtc = headerOne(input.headers, 'x-civic-signature-timestamp');
      const signatureHex = headerOne(input.headers, 'x-civic-signature');
      if (subjectId === undefined || representativeKeyId === undefined || signedAtUtc === undefined || signatureHex === undefined) {
        return civicJson(401, { error: 'UNAUTHENTICATED', message: 'subject representative headers required' });
      }
      const result = civic.postRebuttal({
        claimId: parsedPath.claimId,
        path: input.path,
        method: input.method,
        bodyUtf8,
        body: input.body,
        idempotencyKey,
        representative: Object.freeze({
          subjectId,
          representativeKeyId,
          signedAtUtc: canonicalizeCegUtcInstant(signedAtUtc),
          signatureHex,
        }),
      });
      return civicJson(result.status, result.ok ? result.body : result.body);
    }
    if (parsedPath.tail === 'challenges') {
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return civicJson(400, { error: 'VALIDATION_FAILED', message: 'Idempotency-Key required' });
      }
      const developerKey = headerOne(input.headers, 'x-sunrey-developer-key');
      if (developerKey === undefined || developerKey.length === 0) {
        return civicJson(401, { error: 'UNAUTHENTICATED', message: 'X-SunRey-Developer-Key required' });
      }
      const result = civic.postChallenge({
        claimId: parsedPath.claimId,
        bodyUtf8,
        body: input.body,
        idempotencyKey,
        developerApiKey: developerKey,
      });
      return civicJson(result.status, result.ok ? result.body : result.body);
    }
    return civicJson(405, { error: 'VALIDATION_FAILED', message: 'method not allowed' });
  }

  return civicJson(405, { error: 'VALIDATION_FAILED', message: 'method not allowed' });
}

export function createIntegrityGatewayDelegate(civic: CivicIntegrityApiService): Readonly<{
  dispatch(input: IntegrityGatewayDispatchInput): IntegrityGatewayDispatchResult | null;
}> {
  return Object.freeze({
    dispatch(input) {
      return dispatchCivicIntegrityHttp(civic, input);
    },
  });
}