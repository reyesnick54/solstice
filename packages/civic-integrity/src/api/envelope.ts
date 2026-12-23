import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { CIVIC_LEGAL_REVIEW_STATE } from '../events/common.ts';
import { PUBLICATION_ENABLED } from '../measures/board/types.ts';
import type { CivicAccessClass } from './access.ts';

export const CIVIC_API_ENVELOPE_SCHEMA = 'sunrey.civic.api_envelope.v1' as const;

export type CivicDataState = 'SIMULATION' | 'SANDBOX' | 'RESEARCH';

export type CivicApiLabels = Readonly<{
  readonly legalReviewState: typeof CIVIC_LEGAL_REVIEW_STATE;
  readonly publicationEnabled: false;
  readonly cipWave: 'wave9-api-platform';
  readonly accessClass: CivicAccessClass;
}>;

export type CivicEnvelopeContext = Readonly<{
  readonly asOfUtc: UtcInstant;
  readonly dataState: CivicDataState;
  readonly accessClass: CivicAccessClass;
  readonly labels: CivicApiLabels;
}>;

export type CivicResponseEnvelope<T> = Readonly<{
  readonly schema: typeof CIVIC_API_ENVELOPE_SCHEMA;
  readonly envelopeDigest: string;
  readonly asOfUtc: string;
  readonly dataState: CivicDataState;
  readonly labels: CivicApiLabels;
  readonly data: T;
}>;

export function decimalStringFromBigInt(value: bigint): string {
  return value.toString(10);
}

/** Fixed-scale Q32.32 as a decimal string (integer units in wire API). */
export function decimalStringFromQ32(value: bigint): string {
  return value.toString(10);
}

export function civicMoneyMinorDecimal(value: bigint): string {
  return value.toString(10);
}

function serializeEnvelopeData(data: unknown): unknown {
  if (typeof data === 'bigint') {
    return data.toString(10);
  }
  if (data === null || typeof data !== 'object') {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map((item) => serializeEnvelopeData(item));
  }
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    out[key] = serializeEnvelopeData(value);
  }
  return out;
}

export function envelopeDigestFor(input: {
  readonly asOfUtc: UtcInstant;
  readonly dataState: CivicDataState;
  readonly labels: CivicApiLabels;
  readonly data: unknown;
}): string {
  const wireData = serializeEnvelopeData(input.data);
  return civicRecordDigest('sunrey/civic/api_envelope/v1', {
    schemaVersion: CIVIC_API_ENVELOPE_SCHEMA,
    asOfUtc: input.asOfUtc,
    dataState: input.dataState,
    labels: input.labels,
    data: wireData,
  });
}

export function wrapCivicEnvelope<T>(data: T, ctx: CivicEnvelopeContext): CivicResponseEnvelope<T> {
  const labels = Object.freeze({
    legalReviewState: CIVIC_LEGAL_REVIEW_STATE,
    publicationEnabled: PUBLICATION_ENABLED,
    cipWave: 'wave9-api-platform' as const,
    accessClass: ctx.accessClass,
  });
  const envelopeDigest = envelopeDigestFor({
    asOfUtc: ctx.asOfUtc,
    dataState: ctx.dataState,
    labels,
    data,
  });
  return Object.freeze({
    schema: CIVIC_API_ENVELOPE_SCHEMA,
    envelopeDigest,
    asOfUtc: ctx.asOfUtc,
    dataState: ctx.dataState,
    labels,
    data,
  });
}

export function defaultCivicApiLabels(accessClass: CivicAccessClass): CivicApiLabels {
  return Object.freeze({
    legalReviewState: CIVIC_LEGAL_REVIEW_STATE,
    publicationEnabled: PUBLICATION_ENABLED,
    cipWave: 'wave9-api-platform',
    accessClass,
  });
}