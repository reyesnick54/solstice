/** Public testimony identifiers — safe to log, anchor, and index (no narrative or PII). */

export const TESTIMONY_COMMITMENT_SCHEMA = 'cip.testimony.commitment.v1' as const;

export const TESTIMONY_ANCHOR_SCHEMA = 'sunrey.civic_integrity.testimony_commitment.v1' as const;

export type MonthBucket = `${number}-${string}`;

export type TestimonyPublicMetadataV1 = Readonly<{
  readonly schema: typeof TESTIMONY_COMMITMENT_SCHEMA;
  readonly testimonyId: string;
  readonly partnerId: string;
  readonly custodianSetId: string;
  readonly custodianSetVersion: string;
  readonly monthBucket: MonthBucket;
  readonly commitmentDigest: string;
}>;

export type TestimonyIntakeRecordV1 = Readonly<{
  readonly schema: 'cip.testimony.intake_record.v1';
  readonly metadata: TestimonyPublicMetadataV1;
  readonly receivedAtUtc: string;
  readonly sequence: bigint;
}>;