import { createHash } from 'node:crypto';

import {
  asMonthBucket,
  TESTIMONY_PROHIBITED_FIELDS,
  type MonthBucket,
  type TestimonyProhibitedField,
} from './types.ts';

export const TESTIMONY_PLAINTEXT_SCHEMA = 'sunrey.civic_integrity.testimony.plaintext.v1' as const;

/** Opaque branded testimony body; construct only via `sealTestimonyPlaintext`. */
export type TestimonyPlaintext = Readonly<{
  readonly schemaId: typeof TESTIMONY_PLAINTEXT_SCHEMA;
  readonly categoryCode: string;
  readonly regionIso3166_2: string;
  readonly monthBucket: MonthBucket;
  readonly witnessToken: string;
  readonly __brand: 'TestimonyPlaintext';
}>;

const CATEGORY_RE = /^[A-Z0-9][A-Z0-9._-]{0,31}$/;
const REGION_RE = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;
const WITNESS_RE = /^wt_[0-9a-f]{16,64}$/;

export type TestimonyPlaintextInput = Readonly<{
  readonly categoryCode: string;
  readonly regionIso3166_2: string;
  readonly monthBucket: string;
  readonly witnessToken: string;
}>;

export function sealTestimonyPlaintext(input: TestimonyPlaintextInput): TestimonyPlaintext {
  assertNoProhibitedKeys(input as Record<string, unknown>);
  if (!CATEGORY_RE.test(input.categoryCode)) {
    throw new TypeError('categoryCode must be uppercase alphanumeric');
  }
  if (!REGION_RE.test(input.regionIso3166_2)) {
    throw new TypeError('regionIso3166_2 must be ISO 3166-2');
  }
  const monthBucket = asMonthBucket(input.monthBucket);
  if (!WITNESS_RE.test(input.witnessToken)) {
    throw new TypeError('witnessToken must match wt_<hex>');
  }
  return Object.freeze({
    schemaId: TESTIMONY_PLAINTEXT_SCHEMA,
    categoryCode: input.categoryCode,
    regionIso3166_2: input.regionIso3166_2,
    monthBucket,
    witnessToken: input.witnessToken,
    __brand: 'TestimonyPlaintext' as const,
  });
}

export function digestTestimonyPlaintext(plaintext: TestimonyPlaintext): string {
  const canonical = Buffer.from(
    JSON.stringify({
      schemaId: plaintext.schemaId,
      categoryCode: plaintext.categoryCode,
      regionIso3166_2: plaintext.regionIso3166_2,
      monthBucket: plaintext.monthBucket,
      witnessToken: plaintext.witnessToken,
    }),
    'utf8',
  );
  return createHash('sha256').update(canonical).digest('hex');
}

export function parseTestimonyPlaintextJson(json: string): TestimonyPlaintextInput {
  const value = JSON.parse(json) as Record<string, unknown>;
  assertNoProhibitedKeys(value);
  return {
    categoryCode: String(value.categoryCode ?? ''),
    regionIso3166_2: String(value.regionIso3166_2 ?? ''),
    monthBucket: String(value.monthBucket ?? ''),
    witnessToken: String(value.witnessToken ?? ''),
  };
}

function assertNoProhibitedKeys(record: Record<string, unknown>): void {
  for (const key of Object.keys(record)) {
    if ((TESTIMONY_PROHIBITED_FIELDS as readonly string[]).includes(key)) {
      throw new TypeError(`prohibited testimony field: ${key as TestimonyProhibitedField}`);
    }
  }
}