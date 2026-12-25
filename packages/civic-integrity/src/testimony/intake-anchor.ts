import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import type { TestimonyPublicAnchorV1 } from './public-artifact.ts';

export const TESTIMONY_INTAKE_ANCHOR_SCHEMA = 'sunrey.civic_integrity.testimony_public_anchor.v1' as const;

export function testimonyIntakeAnchorPurpose(testimonyCommitmentDigest: string): string {
  return `cip.testimony.public_anchor:${testimonyCommitmentDigest}`;
}

export function testimonyIntakeEvidenceAnchorPayload(
  anchor: TestimonyPublicAnchorV1,
): Readonly<{
  readonly vaultRecordHash: string;
  readonly schemaId: typeof TESTIMONY_INTAKE_ANCHOR_SCHEMA;
  readonly purpose: string;
}> {
  const payload = Buffer.concat([
    encodeString(anchor.schema),
    encodeString(anchor.testimonyCommitmentDigest),
    encodeString(anchor.partnerId),
    encodeString(anchor.custodianSetId),
    encodeString(String(anchor.custodianSetVersion)),
    encodeString(anchor.monthBucket),
  ]);
  const vaultRecordHash = civicDomainDigest('sunrey/civic/testimony_intake_anchor/v1', payload);
  return Object.freeze({
    vaultRecordHash,
    schemaId: TESTIMONY_INTAKE_ANCHOR_SCHEMA,
    purpose: testimonyIntakeAnchorPurpose(anchor.testimonyCommitmentDigest),
  });
}