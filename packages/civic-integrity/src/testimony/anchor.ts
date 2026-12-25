import { createHash } from 'node:crypto';

import type { TestimonyCommitmentV1 } from './types.ts';
import { TESTIMONY_COMMITMENT_SCHEMA } from './types.ts';

export const TESTIMONY_ANCHOR_SCHEMA = 'sunrey.civic_integrity.testimony_anchor.v1' as const;

export type TestimonyAnchorPayloadV1 = Readonly<{
  readonly schemaId: typeof TESTIMONY_ANCHOR_SCHEMA;
  readonly commitmentDigest: string;
  readonly purpose: string;
  readonly partnerId: string;
  readonly monthBucket: string;
}>;

export function testimonyAnchorPurpose(commitmentDigest: string): string {
  return `cip.testimony.commitment.anchor:${commitmentDigest}`;
}

export function digestTestimonyCommitment(commitment: TestimonyCommitmentV1): string {
  const body = Buffer.from(
    JSON.stringify({
      schemaId: TESTIMONY_COMMITMENT_SCHEMA,
      partnerId: commitment.partnerId,
      monthBucket: commitment.monthBucket,
      regionIso3166_2: commitment.regionIso3166_2,
      categoryCode: commitment.categoryCode,
      ciphertextDigest: commitment.ciphertextDigest,
    }),
    'utf8',
  );
  return createHash('sha256').update(body).digest('hex');
}

export function buildTestimonyAnchorPayload(commitment: TestimonyCommitmentV1): TestimonyAnchorPayloadV1 {
  const commitmentDigest = digestTestimonyCommitment(commitment);
  return Object.freeze({
    schemaId: TESTIMONY_ANCHOR_SCHEMA,
    commitmentDigest,
    purpose: testimonyAnchorPurpose(commitmentDigest),
    partnerId: commitment.partnerId,
    monthBucket: commitment.monthBucket,
  });
}