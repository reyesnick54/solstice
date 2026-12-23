import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { SkyreyTradingProfile } from '../policy/facts.ts';
import { Q32_SCALE } from '../emission/wise.ts';

/** Aligned with `ConsumerSkyreyNetworkState` / `SkyreyTradingProfile`; civic-integrity does not import kernel. */
export const CIP_NETWORK_STATES = ['simulation', 'testnet', 'live', 'NOT_APPLICABLE'] as const;
export type CipNetworkState = (typeof CIP_NETWORK_STATES)[number];

export const CIP_API_DATA_STATES = [
  'SKYREY_TEST_COIN_SIMULATION',
  'SKYREY_TEST_COIN_TESTNET',
  'NOT_APPLICABLE',
] as const;
export type CipApiDataState = (typeof CIP_API_DATA_STATES)[number];

export const CIP_API_TEST_COIN_LABELS = ['NON_PRODUCTION_TEST_COINS'] as const;
export type CipApiTestCoinLabel = (typeof CIP_API_TEST_COIN_LABELS)[number];

export type CipApiStateBlock = Readonly<{
  readonly dataState: CipApiDataState;
  readonly networkState: CipNetworkState;
  readonly testCoinLabel: CipApiTestCoinLabel | null;
}>;

export const CIP_API_STATE_NOT_APPLICABLE: CipApiStateBlock = Object.freeze({
  dataState: 'NOT_APPLICABLE',
  networkState: 'NOT_APPLICABLE',
  testCoinLabel: null,
});

export const CIP_API_READ_MODES = ['asKnown', 'asPublished'] as const;
export type CipApiReadMode = (typeof CIP_API_READ_MODES)[number];

export type CipApiQueryContext = Readonly<{
  readonly asOfUtc: UtcInstant | null;
  readonly readMode: CipApiReadMode | null;
}>;

export const CIP_API_DEFAULT_QUERY: CipApiQueryContext = Object.freeze({
  asOfUtc: null,
  readMode: null,
});

export type CipApiPagination = Readonly<{
  readonly cursor: string | null;
  readonly nextCursor: string | null;
  readonly pageSize: number | null;
  readonly hasMore: boolean;
}>;

export const CIP_API_ERROR_CATEGORIES = [
  'VALIDATION',
  'NOT_FOUND',
  'POLICY',
  'CONFLICT',
  'PRECONDITION',
  'RATE_LIMIT',
  'INTERNAL',
] as const;
export type CipApiErrorCategory = (typeof CIP_API_ERROR_CATEGORIES)[number];

export const CIP_API_ERROR_CODES = [
  'VALIDATION',
  'NOT_FOUND',
  'POLICY_DENIED',
  'CONFLICT',
  'STALE_AS_OF',
  'INVALID_CURSOR',
  'INVALID_Q32',
  'INVALID_READ_MODE',
  'PRECONDITION_FAILED',
  'RATE_LIMITED',
  'INTERNAL',
] as const;
export type CipApiErrorCode = (typeof CIP_API_ERROR_CODES)[number];

export type CipApiErrorBody = Readonly<{
  readonly errorCode: CipApiErrorCode;
  readonly category: CipApiErrorCategory;
  readonly message: string;
  readonly retryable: boolean;
  readonly detailsSafeForClient: Readonly<Record<string, string>>;
}>;

/** ADR-0053 I4 and ADR-0057: forbidden on any civic API `data` payload. */
export const CIP_API_I4_FORBIDDEN_FIELD_NAMES = Object.freeze([
  'rank',
  'score',
  'index',
  'rating',
  'grade',
  'civicScore',
  'integrityRank',
  'countryRank',
] as const);

export type CipListCursorV1 = Readonly<{
  readonly schema: 'cip.api_cursor.v1';
  readonly anchor: string;
  readonly tieBreaker: string;
}>;

const Q32_DECIMAL = /^\d+$/;

function cipApiCanonicalJson(value: unknown): string {
  if (typeof value === 'bigint') {
    return JSON.stringify(value.toString(10));
  }
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => cipApiCanonicalJson(entry)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${cipApiCanonicalJson(obj[key])}`).join(',')}}`;
}

export function cipApiStateFromTradingProfile(profile: SkyreyTradingProfile): CipApiStateBlock {
  if (profile === 'live') {
    return Object.freeze({
      dataState: 'NOT_APPLICABLE',
      networkState: 'live',
      testCoinLabel: null,
    });
  }
  return Object.freeze({
    dataState: profile === 'testnet' ? 'SKYREY_TEST_COIN_TESTNET' : 'SKYREY_TEST_COIN_SIMULATION',
    networkState: profile,
    testCoinLabel: 'NON_PRODUCTION_TEST_COINS',
  });
}

export function normalizeCipApiStateBlock(state: CipApiStateBlock): CipApiStateBlock {
  if (!(CIP_API_DATA_STATES as readonly string[]).includes(state.dataState)) {
    throw new TypeError('invalid dataState');
  }
  if (!(CIP_NETWORK_STATES as readonly string[]).includes(state.networkState)) {
    throw new TypeError('invalid networkState');
  }
  if (state.testCoinLabel !== null && !(CIP_API_TEST_COIN_LABELS as readonly string[]).includes(state.testCoinLabel)) {
    throw new TypeError('invalid testCoinLabel');
  }
  if (state.networkState === 'live' && state.testCoinLabel !== null) {
    throw new TypeError('live networkState must not carry testCoinLabel');
  }
  if (state.networkState !== 'live' && state.networkState !== 'NOT_APPLICABLE') {
    if (state.testCoinLabel !== 'NON_PRODUCTION_TEST_COINS') {
      throw new TypeError('non-live SkyRey states require NON_PRODUCTION_TEST_COINS label');
    }
  }
  return Object.freeze({ ...state });
}

export function normalizeCipApiQueryContext(query?: CipApiQueryContext): CipApiQueryContext {
  if (!query) {
    return CIP_API_DEFAULT_QUERY;
  }
  const asOfUtc = query.asOfUtc === null ? null : asUtcInstant(query.asOfUtc);
  if (asOfUtc !== null) {
    requireCanonicalCegUtcInstant(asOfUtc);
  }
  if (query.readMode !== null && !(CIP_API_READ_MODES as readonly string[]).includes(query.readMode)) {
    throw new TypeError('invalid readMode');
  }
  return Object.freeze({ asOfUtc, readMode: query.readMode });
}

export function parseCipApiAsOfParam(value: string | null | undefined): UtcInstant | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const instant = asUtcInstant(value);
  requireCanonicalCegUtcInstant(instant);
  return instant;
}

export function parseCipApiReadModeParam(value: string | null | undefined): CipApiReadMode | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (!(CIP_API_READ_MODES as readonly string[]).includes(value)) {
    throw new TypeError('INVALID_READ_MODE');
  }
  return value as CipApiReadMode;
}

export function normalizeCipApiPagination(pagination: CipApiPagination): CipApiPagination {
  if (pagination.pageSize !== null) {
    if (!Number.isInteger(pagination.pageSize) || pagination.pageSize <= 0 || pagination.pageSize > 200) {
      throw new TypeError('invalid pageSize');
    }
  }
  if (pagination.hasMore && pagination.nextCursor === null) {
    throw new TypeError('hasMore requires nextCursor');
  }
  return Object.freeze({ ...pagination });
}

export function encodeCipListCursor(cursor: Omit<CipListCursorV1, 'schema'> & Partial<Pick<CipListCursorV1, 'schema'>>): string {
  const payload: CipListCursorV1 = Object.freeze({
    schema: 'cip.api_cursor.v1',
    anchor: cursor.anchor,
    tieBreaker: cursor.tieBreaker,
  });
  return Buffer.from(cipApiCanonicalJson(payload), 'utf8').toString('base64url');
}

export function decodeCipListCursor(encoded: string): CipListCursorV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new TypeError('INVALID_CURSOR');
  }
  const record = parsed as Record<string, unknown>;
  if (record.schema !== 'cip.api_cursor.v1') {
    throw new TypeError('INVALID_CURSOR');
  }
  if (typeof record.anchor !== 'string' || typeof record.tieBreaker !== 'string') {
    throw new TypeError('INVALID_CURSOR');
  }
  return Object.freeze({
    schema: 'cip.api_cursor.v1',
    anchor: record.anchor,
    tieBreaker: record.tieBreaker,
  });
}

export function formatQ32Api(value: bigint): string {
  if (value < 0n || value > Q32_SCALE * 2n) {
    throw new RangeError('Q32 out of representable API range');
  }
  return value.toString(10);
}

export function parseQ32Api(value: string): bigint {
  if (!Q32_DECIMAL.test(value)) {
    throw new TypeError('INVALID_Q32');
  }
  const parsed = BigInt(value);
  if (parsed < 0n) {
    throw new TypeError('INVALID_Q32');
  }
  return parsed;
}

export function cipApiWeakEtag(envelopeDigest: string): string {
  if (!/^[a-f0-9]{64}$/.test(envelopeDigest)) {
    throw new TypeError('envelopeDigest must be lowercase sha256 hex');
  }
  return `W/"${envelopeDigest}"`;
}

export function parseCipApiIfNoneMatch(header: string | null | undefined): string | null {
  if (header === null || header === undefined || header === '') {
    return null;
  }
  const trimmed = header.trim();
  if (trimmed === '*') {
    return '*';
  }
  const weak = /^W\/"([a-f0-9]{64})"$/.exec(trimmed);
  if (weak) {
    return weak[1]!;
  }
  const strong = /^"([a-f0-9]{64})"$/.exec(trimmed);
  if (strong) {
    return strong[1]!;
  }
  throw new TypeError('malformed If-None-Match');
}

export function cipApiEnvelopeNotModified(envelopeDigest: string, ifNoneMatch: string | null | undefined): boolean {
  const parsed = ifNoneMatch === null || ifNoneMatch === undefined || ifNoneMatch === '' ? null : parseCipApiIfNoneMatch(ifNoneMatch);
  if (parsed === null) {
    return false;
  }
  if (parsed === '*') {
    return true;
  }
  return parsed === envelopeDigest;
}

export function httpStatusForCipApiError(error: CipApiErrorBody): number {
  if (error.category === 'INTERNAL') {
    return 500;
  }
  switch (error.errorCode) {
    case 'NOT_FOUND':
      return 404;
    case 'POLICY_DENIED':
      return 403;
    case 'CONFLICT':
      return 409;
    case 'STALE_AS_OF':
    case 'PRECONDITION_FAILED':
      return 412;
    case 'INVALID_CURSOR':
    case 'INVALID_Q32':
    case 'INVALID_READ_MODE':
    case 'VALIDATION':
      return 400;
    case 'RATE_LIMITED':
      return 429;
    default:
      return 400;
  }
}

export function cipApiError(input: {
  readonly errorCode: CipApiErrorCode;
  readonly category: CipApiErrorCategory;
  readonly message: string;
  readonly retryable: boolean;
  readonly detailsSafeForClient?: Readonly<Record<string, string>>;
}): CipApiErrorBody {
  return Object.freeze({
    errorCode: input.errorCode,
    category: input.category,
    message: input.message,
    retryable: input.retryable,
    detailsSafeForClient: Object.freeze({ ...(input.detailsSafeForClient ?? {}) }),
  });
}

export function assertCipApiPayloadI4Safe(value: unknown, path = 'data'): void {
  if (value === null || typeof value !== 'object') {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertCipApiPayloadI4Safe(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if ((CIP_API_I4_FORBIDDEN_FIELD_NAMES as readonly string[]).includes(key)) {
      throw new TypeError(`I4: forbidden field ${path}.${key}`);
    }
    assertCipApiPayloadI4Safe(child, `${path}.${key}`);
  }
}