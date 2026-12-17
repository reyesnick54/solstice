import type { ReyBeamSpanRecord } from './types.ts';
import { type ReyBeamCorrelationId, asReyBeamCorrelationId } from './types.ts';

export const REYBEAM_SAFE_CORRELATION_ATTRIBUTE_KEYS = [
  'correlationId',
  'requestId',
  'traceId',
  'intentId',
  'evidenceRecordId',
  'journalId',
  'phase',
  'decisionStatus',
  'flow',
] as const;

export type ReyBeamSafeCorrelationAttributes = Readonly<
  Partial<Record<(typeof REYBEAM_SAFE_CORRELATION_ATTRIBUTE_KEYS)[number], string>>
>;

export function safeReyBeamCorrelationAttributes(
  input: ReyBeamSafeCorrelationAttributes,
): ReyBeamSafeCorrelationAttributes {
  const out: Record<string, string> = {};
  for (const key of REYBEAM_SAFE_CORRELATION_ATTRIBUTE_KEYS) {
    const value = input[key];
    if (typeof value === 'string' && value.length > 0) {
      out[key] = value;
    }
  }
  return Object.freeze(out);
}

export function correlateReyBeamSpan(
  span: ReyBeamSpanRecord,
  refs: ReyBeamSafeCorrelationAttributes,
): ReyBeamSpanRecord {
  const safe = safeReyBeamCorrelationAttributes(refs);
  return Object.freeze({
    ...span,
    attributes: Object.freeze({
      ...span.attributes,
      ...safe,
    }),
  });
}

export function correlationIdFromIdempotencyKey(idempotencyKey: string): ReyBeamCorrelationId {
  return asReyBeamCorrelationId(`reybeam-corr:${idempotencyKey}`);
}