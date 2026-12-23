import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { assertCivicHashDomain } from '../codec/domains.ts';
import type { CipDomainLayer } from '../layers.ts';
import { defaultCipLegalReview, type CipLegalReviewEnvelope } from '../legal-review.ts';
import type { CipApiPagination, CipApiQueryContext, CipApiStateBlock } from './conventions.ts';
import {
  CIP_API_READ_MODES,
  assertCipApiPayloadI4Safe,
  cipApiWeakEtag,
  normalizeCipApiPagination,
  normalizeCipApiQueryContext,
  normalizeCipApiStateBlock,
} from './conventions.ts';

export const CIP_API_ENVELOPE_SCHEMA = 'cip.api_envelope.v1' as const;
export const CIP_API_ENVELOPE_HASH_DOMAIN = 'sunrey/civic/api_envelope/v1' as const;
export const CIP_API_VERSION = 'v1' as const;

export type CipApiEnvelopeSchema = typeof CIP_API_ENVELOPE_SCHEMA;

export type CipApiSuccessEnvelope<T = unknown> = Readonly<{
  readonly schemaVersion: CipApiEnvelopeSchema;
  readonly apiVersion: typeof CIP_API_VERSION;
  readonly legalReviewState: CipLegalReviewEnvelope['legalReviewState'];
  readonly requestId: string;
  readonly generatedAtUtc: UtcInstant;
  /** Serving layer for this endpoint; null when the route spans layers or is administrative. */
  readonly layer: CipDomainLayer | null;
  readonly state: CipApiStateBlock;
  readonly query: CipApiQueryContext;
  readonly pagination: CipApiPagination | null;
  readonly envelopeDigest: string;
  readonly etag: string;
  readonly data: T;
  readonly error: null;
}>;

export type CipApiFailureEnvelope = Readonly<{
  readonly schemaVersion: CipApiEnvelopeSchema;
  readonly apiVersion: typeof CIP_API_VERSION;
  readonly legalReviewState: CipLegalReviewEnvelope['legalReviewState'];
  readonly requestId: string;
  readonly generatedAtUtc: UtcInstant;
  readonly layer: CipDomainLayer | null;
  readonly state: CipApiStateBlock;
  readonly query: CipApiQueryContext;
  readonly pagination: null;
  readonly envelopeDigest: string;
  readonly etag: string;
  readonly data: null;
  readonly error: import('./conventions.ts').CipApiErrorBody;
}>;

export type CipApiEnvelope<T = unknown> = CipApiSuccessEnvelope<T> | CipApiFailureEnvelope;

export type CipApiEnvelopeDraft<T = unknown> = Readonly<{
  readonly requestId: string;
  readonly generatedAtUtc: UtcInstant;
  readonly layer?: CipDomainLayer | null;
  readonly state: CipApiStateBlock;
  readonly query?: CipApiQueryContext;
  readonly pagination?: CipApiPagination | null;
  readonly data: T;
}>;

export type CipApiErrorEnvelopeDraft = Readonly<{
  readonly requestId: string;
  readonly generatedAtUtc: UtcInstant;
  readonly layer?: CipDomainLayer | null;
  readonly state: CipApiStateBlock;
  readonly query?: CipApiQueryContext;
  readonly error: import('./conventions.ts').CipApiErrorBody;
}>;

function digestPayload(record: Record<string, unknown>): string {
  assertCivicHashDomain(CIP_API_ENVELOPE_HASH_DOMAIN);
  return civicRecordDigest(CIP_API_ENVELOPE_HASH_DOMAIN, record);
}

function envelopeForDigest(envelope: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...envelope };
  delete copy.envelopeDigest;
  delete copy.etag;
  return copy;
}

export function computeCipApiEnvelopeDigest(envelope: Record<string, unknown>): string {
  return digestPayload(envelopeForDigest(envelope));
}

export function sealCipApiSuccessEnvelope<T>(draft: CipApiEnvelopeDraft<T>): CipApiSuccessEnvelope<T> {
  if (typeof draft.requestId !== 'string' || draft.requestId.length === 0) {
    throw new TypeError('requestId required');
  }
  assertCipApiPayloadI4Safe(draft.data);
  const legal = defaultCipLegalReview();
  const body: Record<string, unknown> = {
    schemaVersion: CIP_API_ENVELOPE_SCHEMA,
    apiVersion: CIP_API_VERSION,
    legalReviewState: legal.legalReviewState,
    requestId: draft.requestId,
    generatedAtUtc: asUtcInstant(draft.generatedAtUtc),
    layer: draft.layer ?? null,
    state: normalizeCipApiStateBlock(draft.state),
    query: normalizeCipApiQueryContext(draft.query),
    pagination:
      draft.pagination === undefined || draft.pagination === null
        ? null
        : normalizeCipApiPagination(draft.pagination),
    data: draft.data,
    error: null,
  };
  const envelopeDigest = computeCipApiEnvelopeDigest(body);
  const sealed = Object.freeze({
    ...body,
    envelopeDigest,
    etag: cipApiWeakEtag(envelopeDigest),
  }) as CipApiSuccessEnvelope<T>;
  return sealed;
}

export function sealCipApiErrorEnvelope(draft: CipApiErrorEnvelopeDraft): CipApiFailureEnvelope {
  if (typeof draft.requestId !== 'string' || draft.requestId.length === 0) {
    throw new TypeError('requestId required');
  }
  const legal = defaultCipLegalReview();
  const body: Record<string, unknown> = {
    schemaVersion: CIP_API_ENVELOPE_SCHEMA,
    apiVersion: CIP_API_VERSION,
    legalReviewState: legal.legalReviewState,
    requestId: draft.requestId,
    generatedAtUtc: asUtcInstant(draft.generatedAtUtc),
    layer: draft.layer ?? null,
    state: normalizeCipApiStateBlock(draft.state),
    query: normalizeCipApiQueryContext(draft.query),
    pagination: null,
    data: null,
    error: draft.error,
  };
  const envelopeDigest = computeCipApiEnvelopeDigest(body);
  return Object.freeze({
    ...body,
    envelopeDigest,
    etag: cipApiWeakEtag(envelopeDigest),
  }) as CipApiFailureEnvelope;
}

export function assertCipApiEnvelopeShape(value: unknown): asserts value is CipApiEnvelope {
  if (typeof value !== 'object' || value === null) {
    throw new TypeError('CIP API envelope must be an object');
  }
  const record = value as Record<string, unknown>;
  if (record.schemaVersion !== CIP_API_ENVELOPE_SCHEMA) {
    throw new TypeError('unsupported CIP API envelope schemaVersion');
  }
  if (record.apiVersion !== CIP_API_VERSION) {
    throw new TypeError('unsupported CIP API apiVersion');
  }
  if (record.legalReviewState !== 'RESEARCH_REQUIRED') {
    throw new TypeError('CIP API legalReviewState must be RESEARCH_REQUIRED');
  }
  normalizeCipApiStateBlock(record.state as CipApiStateBlock);
  normalizeCipApiQueryContext(record.query as CipApiQueryContext | undefined);
  const hasData = record.data !== null && record.data !== undefined;
  const hasError = record.error !== null && record.error !== undefined;
  if (hasData === hasError) {
    throw new TypeError('CIP API envelope must have exactly one of data or error');
  }
  if (hasData) {
    assertCipApiPayloadI4Safe(record.data);
    if (record.pagination !== null) {
      normalizeCipApiPagination(record.pagination as CipApiPagination);
    }
  }
  if (typeof record.envelopeDigest !== 'string' || record.envelopeDigest.length !== 64) {
    throw new TypeError('envelopeDigest must be sha256 hex');
  }
  if (typeof record.etag !== 'string' || !record.etag.startsWith('W/"')) {
    throw new TypeError('etag must be weak ETag');
  }
  const expected = computeCipApiEnvelopeDigest(record);
  if (record.envelopeDigest !== expected) {
    throw new TypeError('envelopeDigest mismatch');
  }
}

export function isCipApiReadMode(value: string): value is (typeof CIP_API_READ_MODES)[number] {
  return (CIP_API_READ_MODES as readonly string[]).includes(value);
}