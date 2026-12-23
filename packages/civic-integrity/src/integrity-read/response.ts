import type { CipApiEnvelope } from '../api/envelope.ts';
import type { CivicIntegrityApiErrorEnvelope } from '../api/integrity-envelope.ts';

export type CivicIntegrityHandlerBody<T = unknown> =
  | CipApiEnvelope<T>
  | CivicIntegrityApiErrorEnvelope;

export function isCivicIntegrityErrorEnvelope(
  body: CivicIntegrityHandlerBody,
): body is CivicIntegrityApiErrorEnvelope {
  return 'error' in body;
}

export function civicIntegrityHttpStatus(body: CivicIntegrityHandlerBody): number {
  if (!isCivicIntegrityErrorEnvelope(body)) {
    return 200;
  }
  switch (body.error.code) {
    case 'NOT_FOUND':
      return 404;
    case 'AUTHENTICATION_REQUIRED':
      return 401;
    case 'WRONG_SCOPE':
    case 'LICENSE_REQUIRED':
    case 'PUBLICATION_DISABLED':
      return 403;
    case 'INVALID_REQUEST':
    case 'VALIDATION_FAILED':
      return 400;
    default:
      return 400;
  }
}