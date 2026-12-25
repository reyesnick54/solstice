/**
 * Public testimony aggregate release schema (P10.7) — no free text, no person fields.
 */

import { civicRecordDigest } from '../../codec/hash.ts';

import {
  TESTIMONY_RELEASE_DELTA,
  TESTIMONY_RELEASE_EPSILON,
  TESTIMONY_RELEASE_QUERY_VERSION,
} from './params.ts';

export const TESTIMONY_AGGREGATE_RELEASE_SCHEMA = 'cip.testimony.aggregate_release.v1' as const;

const REGION_RE = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;
const MONTH_RE = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
const CATEGORY_RE = /^[A-Z0-9][A-Z0-9._-]{0,31}$/;

export type TestimonyCellOutcome =
  | Readonly<{ readonly kind: 'SUPPRESSED' }>
  | Readonly<{ readonly kind: 'PUBLISHED'; readonly noisyCount: string }>;

export type TestimonyAggregateReleaseV1 = Readonly<{
  readonly schemaId: typeof TESTIMONY_AGGREGATE_RELEASE_SCHEMA;
  readonly queryId: string;
  readonly queryVersion: string;
  readonly categoryCodes: readonly string[];
  readonly regionIso3166_2: readonly string[];
  readonly monthBuckets: readonly string[];
  readonly outcomes: readonly TestimonyCellOutcome[];
  readonly epsilonNum: string;
  readonly epsilonDen: string;
  readonly deltaNum: string;
  readonly deltaDen: string;
  readonly dpSeedCommitment: string;
  readonly dpSeedRevealHex: string;
  readonly budgetEventDigest: string;
  readonly custodianDecisionDigests: readonly string[];
  readonly releaseDigest: string;
}>;

export type TestimonyReleaseValidationError =
  | 'UNKNOWN_KEY'
  | 'FREE_TEXT_FIELD'
  | 'SUBDIVISION_TOO_FINE'
  | 'INVALID_CATEGORY'
  | 'INVALID_MONTH'
  | 'INVALID_REGION'
  | 'LENGTH_MISMATCH'
  | 'SCHEMA_MISMATCH'
  | 'ZERO_PUBLISHED_COUNT';

const ALLOWED_KEYS = new Set([
  'schemaId',
  'queryId',
  'queryVersion',
  'categoryCodes',
  'regionIso3166_2',
  'monthBuckets',
  'outcomes',
  'epsilonNum',
  'epsilonDen',
  'deltaNum',
  'deltaDen',
  'dpSeedCommitment',
  'dpSeedRevealHex',
  'budgetEventDigest',
  'custodianDecisionDigests',
  'releaseDigest',
]);

export function validateTestimonyAggregateRelease(
  value: unknown,
): { ok: true; release: TestimonyAggregateReleaseV1 } | { ok: false; code: TestimonyReleaseValidationError } {
  if (!value || typeof value !== 'object') return { ok: false, code: 'SCHEMA_MISMATCH' };
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!ALLOWED_KEYS.has(key)) {
      return { ok: false, code: 'UNKNOWN_KEY' };
    }
    if (key === 'notes' || key === 'narrative' || key === 'description' || key === 'freeText') {
      return { ok: false, code: 'FREE_TEXT_FIELD' };
    }
  }
  if (record.schemaId !== TESTIMONY_AGGREGATE_RELEASE_SCHEMA) return { ok: false, code: 'SCHEMA_MISMATCH' };
  if (typeof record.queryId !== 'string' || record.queryId.length === 0) return { ok: false, code: 'SCHEMA_MISMATCH' };
  if (record.queryVersion !== TESTIMONY_RELEASE_QUERY_VERSION) return { ok: false, code: 'SCHEMA_MISMATCH' };

  const categoryCodes = record.categoryCodes;
  const regions = record.regionIso3166_2;
  const months = record.monthBuckets;
  const outcomes = record.outcomes;
  if (
    !Array.isArray(categoryCodes) ||
    !Array.isArray(regions) ||
    !Array.isArray(months) ||
    !Array.isArray(outcomes)
  ) {
    return { ok: false, code: 'SCHEMA_MISMATCH' };
  }
  const n = categoryCodes.length;
  if (regions.length !== n || months.length !== n || outcomes.length !== n) {
    return { ok: false, code: 'LENGTH_MISMATCH' };
  }

  for (const code of categoryCodes) {
    if (typeof code !== 'string' || !CATEGORY_RE.test(code)) return { ok: false, code: 'INVALID_CATEGORY' };
  }
  for (const month of months) {
    if (typeof month !== 'string' || !MONTH_RE.test(month)) return { ok: false, code: 'INVALID_MONTH' };
  }
  for (const region of regions) {
    if (typeof region !== 'string') return { ok: false, code: 'INVALID_REGION' };
    if (!REGION_RE.test(region)) return { ok: false, code: 'INVALID_REGION' };
    const segments = region.split('-');
    if (segments.length > 2) return { ok: false, code: 'SUBDIVISION_TOO_FINE' };
  }

  const parsedOutcomes: TestimonyCellOutcome[] = [];
  for (const row of outcomes) {
    if (!row || typeof row !== 'object') return { ok: false, code: 'SCHEMA_MISMATCH' };
    const outcome = row as Record<string, unknown>;
    if (outcome.kind === 'SUPPRESSED') {
      parsedOutcomes.push(Object.freeze({ kind: 'SUPPRESSED' }));
      continue;
    }
    if (outcome.kind === 'PUBLISHED') {
      if (typeof outcome.noisyCount !== 'string' || !/^[0-9]+$/.test(outcome.noisyCount)) {
        return { ok: false, code: 'SCHEMA_MISMATCH' };
      }
      if (outcome.noisyCount === '0') return { ok: false, code: 'ZERO_PUBLISHED_COUNT' };
      parsedOutcomes.push(Object.freeze({ kind: 'PUBLISHED', noisyCount: outcome.noisyCount }));
      continue;
    }
    return { ok: false, code: 'SCHEMA_MISMATCH' };
  }

  const release = Object.freeze({
    schemaId: TESTIMONY_AGGREGATE_RELEASE_SCHEMA,
    queryId: record.queryId as string,
    queryVersion: TESTIMONY_RELEASE_QUERY_VERSION,
    categoryCodes: Object.freeze([...categoryCodes]),
    regionIso3166_2: Object.freeze([...regions]),
    monthBuckets: Object.freeze([...months]),
    outcomes: Object.freeze(parsedOutcomes),
    epsilonNum: String(record.epsilonNum ?? TESTIMONY_RELEASE_EPSILON.num),
    epsilonDen: String(record.epsilonDen ?? TESTIMONY_RELEASE_EPSILON.den),
    deltaNum: String(record.deltaNum ?? TESTIMONY_RELEASE_DELTA.num),
    deltaDen: String(record.deltaDen ?? TESTIMONY_RELEASE_DELTA.den),
    dpSeedCommitment: String(record.dpSeedCommitment ?? ''),
    dpSeedRevealHex: String(record.dpSeedRevealHex ?? ''),
    budgetEventDigest: String(record.budgetEventDigest ?? ''),
    custodianDecisionDigests: Object.freeze(
      Array.isArray(record.custodianDecisionDigests)
        ? record.custodianDecisionDigests.map((d) => String(d))
        : [],
    ),
    releaseDigest: String(record.releaseDigest ?? ''),
  });
  return { ok: true, release };
}

export function digestTestimonyAggregateReleaseBody(
  body: Omit<TestimonyAggregateReleaseV1, 'releaseDigest'>,
): string {
  return civicRecordDigest('sunrey/civic/testimony_aggregate_release/v1', {
    schemaId: body.schemaId,
    queryId: body.queryId,
    queryVersion: body.queryVersion,
    categoryCodes: body.categoryCodes,
    regionIso3166_2: body.regionIso3166_2,
    monthBuckets: body.monthBuckets,
    outcomes: body.outcomes,
    epsilonNum: body.epsilonNum,
    epsilonDen: body.epsilonDen,
    deltaNum: body.deltaNum,
    deltaDen: body.deltaDen,
    dpSeedCommitment: body.dpSeedCommitment,
    dpSeedRevealHex: body.dpSeedRevealHex,
    budgetEventDigest: body.budgetEventDigest,
    custodianDecisionDigests: body.custodianDecisionDigests,
  });
}

export function sealTestimonyAggregateRelease(
  body: Omit<TestimonyAggregateReleaseV1, 'releaseDigest'>,
): TestimonyAggregateReleaseV1 {
  const releaseDigest = digestTestimonyAggregateReleaseBody(body);
  return Object.freeze({ ...body, releaseDigest });
}