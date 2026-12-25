/**
 * On-chain / public testimony metadata — no plaintext, victim identifiers, or free text.
 */

export const TESTIMONY_PUBLIC_ARTIFACT_SCHEMA = 'cip.testimony.public_anchor.v1' as const;

export type TestimonyPublicAnchorV1 = Readonly<{
  readonly schema: typeof TESTIMONY_PUBLIC_ARTIFACT_SCHEMA;
  readonly testimonyCommitmentDigest: string;
  readonly partnerId: string;
  readonly custodianSetId: string;
  readonly custodianSetVersion: number;
  readonly monthBucket: string;
}>;

const MONTH_BUCKET_RE = /^\d{4}-\d{2}$/;

export function validateTestimonyPublicAnchor(anchor: TestimonyPublicAnchorV1): void {
  if (!/^[0-9a-f]{64}$/.test(anchor.testimonyCommitmentDigest)) {
    throw new TypeError('testimonyCommitmentDigest must be a 64-char hex SHA-256 digest');
  }
  if (!MONTH_BUCKET_RE.test(anchor.monthBucket)) {
    throw new TypeError('monthBucket must be YYYY-MM');
  }
  if (anchor.custodianSetVersion < 1) {
    throw new RangeError('custodianSetVersion must be positive');
  }
}