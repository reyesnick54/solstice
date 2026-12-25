/** Public testimony identifiers — no plaintext content fields. */

export type TestimonyMonthBucket = `${number}-${string}`;

export type TestimonyCommitmentPublicV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.commitment.v1';
  readonly testimonyId: string;
  readonly commitmentDigest: string;
  readonly partnerId: string;
  readonly custodianSetId: string;
  readonly custodianSetVersion: number;
  readonly monthBucket: TestimonyMonthBucket;
  readonly recordDigest: string;
}>;

export type TestimonyTombstoneReason = 'RETENTION_EXPIRED' | 'WITNESS_WITHDRAWAL' | 'PARTNER_REVOKED';

export type TestimonyTombstoneV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.tombstone.v1';
  readonly commitmentDigest: string;
  readonly testimonyId: string;
  readonly reason: TestimonyTombstoneReason;
  readonly completedAtUtc: string;
  readonly attestationDigests: readonly string[];
  readonly recordDigest: string;
}>;