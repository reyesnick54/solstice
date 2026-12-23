import { createHash } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';

import { canonicalizeCegUtcInstant } from '../graph/canonical-instant.ts';

export const CIVIC_API_ERROR_CODES = [
  'NOT_FOUND',
  'INVALID_REQUEST',
  'UNAUTHENTICATED',
  'FORBIDDEN_SCOPE',
  'RATE_LIMITED',
  'PUBLICATION_DISABLED',
  'LICENSE_REQUIRED',
  'CONFLICT',
  'NOT_ANCHORED_YET',
] as const;
export type CivicApiErrorCode = (typeof CIVIC_API_ERROR_CODES)[number];

export type CivicApiError = Readonly<{
  readonly code: CivicApiErrorCode;
  readonly message: string;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;
}>;

export function civicApiError(input: {
  readonly code: CivicApiErrorCode;
  readonly message: string;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;
}): CivicApiError {
  return Object.freeze({
    code: input.code,
    message: input.message,
    retryable: input.retryable,
    ...(input.details === undefined ? {} : { details: input.details }),
  });
}

type CursorPayload = Readonly<{
  readonly namespace: string;
  readonly asOf: UtcInstant;
  readonly offset: string;
}>;

function cursorDigest(payload: CursorPayload): string {
  const canonical = `${payload.namespace}|${payload.asOf}|${payload.offset}`;
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function encodeCivicApiCursor(input: {
  readonly namespace: string;
  readonly asOf: UtcInstant;
  readonly offset: string;
}): string {
  const asOf = canonicalizeCegUtcInstant(input.asOf);
  const digest = cursorDigest({ namespace: input.namespace, asOf, offset: input.offset });
  const raw = JSON.stringify({ namespace: input.namespace, asOf, offset: input.offset, digest });
  return Buffer.from(raw, 'utf8').toString('base64url');
}

export function decodeCivicApiCursor(
  cursor: string,
  expectedNamespace: string,
): CursorPayload | { readonly error: 'INVALID_PAGINATION_CURSOR' } {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      namespace?: string;
      asOf?: string;
      offset?: string;
      digest?: string;
    };
    if (
      parsed.namespace !== expectedNamespace ||
      typeof parsed.asOf !== 'string' ||
      typeof parsed.offset !== 'string' ||
      typeof parsed.digest !== 'string'
    ) {
      return { error: 'INVALID_PAGINATION_CURSOR' };
    }
    const asOf = canonicalizeCegUtcInstant(parsed.asOf);
    const expectedDigest = cursorDigest({ namespace: expectedNamespace, asOf, offset: parsed.offset });
    if (expectedDigest !== parsed.digest) {
      return { error: 'INVALID_PAGINATION_CURSOR' };
    }
    return Object.freeze({ namespace: expectedNamespace, asOf, offset: parsed.offset });
  } catch {
    return { error: 'INVALID_PAGINATION_CURSOR' };
  }
}

/** Decimal string serialization for bigint minor units and Q32 values on the wire. */
export function decimalStringFromBigint(value: bigint): string {
  return value.toString(10);
}

export function ppmFromQ32(value: bigint, q32Scale: bigint): number {
  if (q32Scale <= 0n) {
    throw new Error('ppmFromQ32: invalid scale');
  }
  return Number((value * 1_000_000n) / q32Scale);
}