import { encodeString, encodeU32, encodeBytes } from '@solstice/sunrey-chain/blocks';

export function encodeTestimonyEncryptionAad(input: Readonly<{
  readonly testimonyId: string;
  readonly partnerId: string;
  readonly custodianSetId: string;
  readonly custodianSetVersion: number;
  readonly monthBucket: string;
}>): Buffer {
  return Buffer.concat([
    encodeString(input.testimonyId),
    encodeString(input.partnerId),
    encodeString(input.custodianSetId),
    encodeU32(input.custodianSetVersion),
    encodeString(input.monthBucket),
  ]);
}

export function encodeTestimonyKeyBindingContext(input: Readonly<{
  readonly testimonyId: string;
  readonly partnerId: string;
  readonly custodianSetId: string;
  readonly custodianSetVersion: number;
  readonly monthBucket: string;
  readonly testimonyCommitmentDigest: string;
}>): Buffer {
  return Buffer.concat([
    encodeString(input.testimonyId),
    encodeString(input.partnerId),
    encodeString(input.custodianSetId),
    encodeU32(input.custodianSetVersion),
    encodeString(input.monthBucket),
    encodeString(input.testimonyCommitmentDigest),
  ]);
}

export function encodeTestimonyShareHybridAad(input: Readonly<{
  readonly testimonyId: string;
  readonly custodianId: string;
  readonly x: number;
  readonly custodianSetId: string;
  readonly version: number;
}>): Buffer {
  if (input.x < 1 || input.x > 255) {
    throw new RangeError('share x must be in 1..255');
  }
  return Buffer.concat([
    encodeString(input.testimonyId),
    encodeString(input.custodianId),
    encodeBytes(Uint8Array.of(input.x)),
    encodeString(input.custodianSetId),
    encodeU32(input.version),
  ]);
}