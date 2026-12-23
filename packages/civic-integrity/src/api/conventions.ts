import { timingSafeEqual } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';
import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import { ONE } from '../verification/fixed.ts';

/** Closed API error codes for Wave 9 (P9.1). */
export const CIP_API_ERROR_CODES = [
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

export type CipApiErrorCode = (typeof CIP_API_ERROR_CODES)[number];

export type CipApiErrorBody = Readonly<{
  readonly code: CipApiErrorCode;
  readonly message: string;
  readonly retryable: boolean;
  readonly details?: Readonly<Record<string, string>>;
}>;

export function cipApiError(
  code: CipApiErrorCode,
  message: string,
  options: Readonly<{ readonly retryable?: boolean; readonly details?: Readonly<Record<string, string>> }> = {},
): CipApiErrorBody {
  return Object.freeze({
    code,
    message,
    retryable: options.retryable ?? code === 'RATE_LIMITED',
    ...(options.details ? { details: Object.freeze({ ...options.details }) } : {}),
  });
}

export function assertCipApiErrorCode(code: string): asserts code is CipApiErrorCode {
  if (!(CIP_API_ERROR_CODES as readonly string[]).includes(code)) {
    throw new TypeError(`unknown CIP API error code ${code}`);
  }
}

const Q32_SCALE = ONE << 32n;

/** Q32 fixed-point wire: decimal string on the 2^32 scale plus parts-per-million for display. */
export type CipQ32WireValue = Readonly<{
  readonly value: string;
  readonly scale: 'Q32';
  readonly ppm: number;
}>;

export function q32ToWire(valueQ32: bigint): CipQ32WireValue {
  if (valueQ32 < 0n) {
    throw new RangeError('Q32 wire value must be non-negative');
  }
  const ppm = Number((valueQ32 * 1_000_000n) / Q32_SCALE);
  return Object.freeze({
    value: valueQ32.toString(10),
    scale: 'Q32',
    ppm,
  });
}

export function wireToQ32(value: CipQ32WireValue): bigint {
  if (value.scale !== 'Q32') {
    throw new TypeError('expected Q32 wire value');
  }
  return BigInt(value.value);
}

/** JSON replacer: bigint → decimal string (envelope and handler outputs). */
export function cipJsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value === 'bigint') {
    return value.toString(10);
  }
  return value;
}

export function serializeCipJson(value: unknown): string {
  return JSON.stringify(value, cipJsonReplacer);
}

export function parseCipJson<T = unknown>(text: string): T {
  return JSON.parse(text) as T;
}

export type CipPaginationCursorPayload = Readonly<{
  readonly asOfUtc: UtcInstant;
  readonly position: string;
}>;

function encodeCursorPayload(payload: CipPaginationCursorPayload): Buffer {
  const asOf = requireCanonicalCegUtcInstant(payload.asOfUtc);
  return Buffer.concat([encodeString(asOf), encodeString(payload.position)]);
}

function cursorIntegrityDigest(payload: CipPaginationCursorPayload): string {
  return civicDomainDigest('sunrey/civic/api_pagination_cursor/v1', encodeCursorPayload(payload));
}

/** Opaque base64url cursor: pins pagination to a specific as-of instant (stable pages). */
export function encodeCipPaginationCursor(payload: CipPaginationCursorPayload): string {
  const asOf = requireCanonicalCegUtcInstant(payload.asOfUtc);
  const body = Object.freeze({
    asOfUtc: asOf,
    position: payload.position,
    digest: cursorIntegrityDigest(Object.freeze({ asOfUtc: asOf, position: payload.position })),
  });
  return Buffer.from(serializeCipJson(body), 'utf8').toString('base64url');
}

export function decodeCipPaginationCursor(encoded: string): CipPaginationCursorPayload {
  let parsed: { asOfUtc?: string; position?: string; digest?: string };
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as typeof parsed;
  } catch {
    throw new TypeError('invalid pagination cursor encoding');
  }
  if (typeof parsed.asOfUtc !== 'string' || typeof parsed.position !== 'string' || typeof parsed.digest !== 'string') {
    throw new TypeError('invalid pagination cursor shape');
  }
  const asOf = requireCanonicalCegUtcInstant(parsed.asOfUtc as UtcInstant);
  const expected = cursorIntegrityDigest(Object.freeze({ asOfUtc: asOf, position: parsed.position }));
  if (parsed.digest !== expected) {
    const a = Buffer.from(parsed.digest, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new TypeError('pagination cursor digest mismatch');
    }
  }
  return Object.freeze({ asOfUtc: asOf, position: parsed.position });
}

/** When `asOf` query param is omitted, callers use wall-clock now then canonicalize. */
export function resolveCipAsOfQuery(asOfParam: string | undefined, nowUtc: UtcInstant): UtcInstant {
  if (asOfParam === undefined || asOfParam === '') {
    return requireCanonicalCegUtcInstant(nowUtc);
  }
  return requireCanonicalCegUtcInstant(asOfParam as UtcInstant);
}

/** Response ETag equals envelopeDigest (P9.1). */
export function envelopeDigestToETag(envelopeDigest: string): string {
  return `"${envelopeDigest}"`;
}