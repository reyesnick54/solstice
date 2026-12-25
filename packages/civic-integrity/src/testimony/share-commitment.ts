import { encodeBytes, encodeString, encodeU32 } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';

/** Commitment over cleartext share bytes for quorum decrypt (P10.5+). */
export function testimonyShareCommitmentDigest(input: Readonly<{
  readonly testimonyId: string;
  readonly custodianSetId: string;
  readonly setVersion: number;
  readonly custodianId: string;
  readonly shareIndex: number;
  readonly shareBytes: Uint8Array;
}>): string {
  if (input.shareIndex < 1 || input.shareIndex > 255) {
    throw new RangeError('shareIndex must be in 1..255');
  }
  const payload = Buffer.concat([
    encodeString(input.testimonyId),
    encodeString(input.custodianSetId),
    encodeU32(input.setVersion),
    encodeString(input.custodianId),
    encodeBytes(Uint8Array.of(input.shareIndex)),
    encodeBytes(input.shareBytes),
  ]);
  return civicRecordDigest('sunrey/civic/testimony_share_commit/v1', {
    schemaVersion: 'cip.testimony.share_commit.v1',
    payloadBase64: payload.toString('base64'),
  });
}

export function testimonySubShareCommitmentDigest(input: Readonly<{
  readonly ceremonyId: string;
  readonly custodianSetId: string;
  readonly setVersion: number;
  readonly fromCustodianId: string;
  readonly toShareIndex: number;
  readonly deltaBytes: Uint8Array;
}>): string {
  return civicRecordDigest('sunrey/civic/testimony_sub_share_commitment/v1', {
    schemaVersion: 'cip.testimony.sub_share_commitment.v1',
    ceremonyId: input.ceremonyId,
    custodianSetId: input.custodianSetId,
    setVersion: input.setVersion,
    fromCustodianId: input.fromCustodianId,
    toShareIndex: input.toShareIndex,
    deltaBase64: Buffer.from(input.deltaBytes).toString('base64'),
  });
}

/** Salted commitment on hybrid-wrapped shares at intake (P10.4 custody). */
export function testimonyWrappedShareCommitmentDigest(input: Readonly<{
  readonly custodianId: string;
  readonly x: number;
  readonly shareBytes: Uint8Array;
  readonly shareSalt: Uint8Array;
}>): string {
  const payload = Buffer.concat([
    encodeString(input.custodianId),
    encodeBytes(Uint8Array.of(input.x & 0xff)),
    encodeBytes(input.shareBytes),
    encodeBytes(input.shareSalt),
  ]);
  return civicDomainDigest('sunrey/civic/testimony_share_commit/v1', payload);
}

export function verifyTestimonyWrappedShareCommitment(input: Readonly<{
  readonly custodianId: string;
  readonly x: number;
  readonly shareBytes: Uint8Array;
  readonly shareSalt: Uint8Array;
  readonly expectedDigest: string;
}>): boolean {
  return testimonyWrappedShareCommitmentDigest(input) === input.expectedDigest;
}