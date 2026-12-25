/**
 * Structured cell fields carried inside partner-encrypted testimony bytes (P10.6/P10.7).
 */

import { testimonyPlaintext, type TestimonyPlaintext } from '../plaintext.ts';

export const TESTIMONY_CELL_PAYLOAD_SCHEMA = 'cip.testimony.plaintext_cell.v1' as const;

const CATEGORY_RE = /^[A-Z0-9][A-Z0-9._-]{0,31}$/;
const REGION_RE = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;
const MONTH_RE = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
const WITNESS_RE = /^wt_[0-9a-f]{16,64}$/;

export type TestimonyCellPayloadV1 = Readonly<{
  readonly schemaVersion: typeof TESTIMONY_CELL_PAYLOAD_SCHEMA;
  readonly categoryCode: string;
  readonly regionIso3166_2: string;
  readonly monthBucket: string;
  readonly witnessToken: string;
}>;

export function encodeTestimonyCellPayload(payload: Omit<TestimonyCellPayloadV1, 'schemaVersion'>): TestimonyPlaintext {
  const body: TestimonyCellPayloadV1 = Object.freeze({
    schemaVersion: TESTIMONY_CELL_PAYLOAD_SCHEMA,
    categoryCode: payload.categoryCode,
    regionIso3166_2: payload.regionIso3166_2,
    monthBucket: payload.monthBucket,
    witnessToken: payload.witnessToken,
  });
  return testimonyPlaintext(Buffer.from(JSON.stringify(body), 'utf8'));
}

export function parseTestimonyCellPayload(plaintext: TestimonyPlaintext): TestimonyCellPayloadV1 {
  const parsed = JSON.parse(Buffer.from(plaintext.bytes).toString('utf8')) as Record<string, unknown>;
  if (parsed.schemaVersion !== TESTIMONY_CELL_PAYLOAD_SCHEMA) {
    throw new TypeError('unexpected testimony cell payload schema');
  }
  const categoryCode = String(parsed.categoryCode ?? '');
  const regionIso3166_2 = String(parsed.regionIso3166_2 ?? '');
  const monthBucket = String(parsed.monthBucket ?? '');
  const witnessToken = String(parsed.witnessToken ?? '');
  if (!CATEGORY_RE.test(categoryCode)) throw new TypeError('categoryCode invalid');
  if (!REGION_RE.test(regionIso3166_2)) throw new TypeError('region invalid');
  if (!MONTH_RE.test(monthBucket)) throw new TypeError('monthBucket invalid');
  if (!WITNESS_RE.test(witnessToken)) throw new TypeError('witnessToken invalid');
  return Object.freeze({
    schemaVersion: TESTIMONY_CELL_PAYLOAD_SCHEMA,
    categoryCode,
    regionIso3166_2,
    monthBucket,
    witnessToken,
  });
}