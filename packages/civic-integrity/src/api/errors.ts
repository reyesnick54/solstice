import { cipApiError, type CipApiErrorCode } from './conventions.ts';

export type CivicApiErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'IDEMPOTENCY_CONFLICT'
  | 'RATE_LIMITED'
  | 'MISSING_BOND';

export type CivicApiErrorBody = Readonly<{
  readonly error: CivicApiErrorCode;
  readonly message: string;
}>;

export type CivicApiResult<T> =
  | Readonly<{ readonly ok: true; readonly status: number; readonly body: T }>
  | Readonly<{ readonly ok: false; readonly status: number; readonly body: CivicApiErrorBody }>;

const LEGACY_TO_CIP: Readonly<Record<CivicApiErrorCode, CipApiErrorCode>> = Object.freeze({
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN_SCOPE',
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION_FAILED: 'INVALID_REQUEST',
  IDEMPOTENCY_CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  MISSING_BOND: 'INVALID_REQUEST',
});

/** Maps a service-layer error body to the P9.1 wire error `{ error: { code, message, retryable, details } }`. */
export function toCipWireError(body: CivicApiErrorBody): Readonly<{ readonly error: ReturnType<typeof cipApiError> }> {
  return Object.freeze({
    error: cipApiError(LEGACY_TO_CIP[body.error] ?? 'INVALID_REQUEST', body.message, { details: { reason: body.error } }),
  });
}

export function isLegacyCivicApiErrorBody(body: unknown): body is CivicApiErrorBody {
  return (
    body !== null &&
    typeof body === 'object' &&
    typeof (body as { error?: unknown }).error === 'string' &&
    typeof (body as { message?: unknown }).message === 'string'
  );
}
