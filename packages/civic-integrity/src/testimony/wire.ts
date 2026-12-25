import { encodeBytes, encodeString, encodeU32, encodeU64 } from '@solstice/sunrey-chain/blocks';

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

export function encodeTestimonySubShareAad(input: {
  readonly testimonyId: string;
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly fromCustodianId: string;
  readonly toCustodianId: string;
}): Buffer {
  return Buffer.concat([
    encodeString('cip.testimony.sub_share_aad.v1'),
    encodeString(input.testimonyId),
    encodeU64(BigInt(input.fromVersion)),
    encodeU64(BigInt(input.toVersion)),
    encodeString(input.fromCustodianId),
    encodeString(input.toCustodianId),
  ]);
}

export function encodeCustodianSetActivationSigningPayload(input: {
  readonly ceremonyId: string;
  readonly custodianSetId: string;
  readonly version: number;
  readonly setDigest: string;
}): Buffer {
  return Buffer.concat([
    encodeString('cip.testimony.custodian_set_sign.v1'),
    encodeString(input.ceremonyId),
    encodeString(input.custodianSetId),
    encodeU64(BigInt(input.version)),
    encodeString(input.setDigest),
  ]);
}

export function encodeProofOfPossessionMessage(input: {
  readonly ceremonyId: string;
  readonly kemPublicKeyBase64: string;
}): Buffer {
  return Buffer.concat([
    encodeString('cip.testimony.custodian_pop.v1'),
    encodeString(input.ceremonyId),
    encodeString(input.kemPublicKeyBase64),
  ]);
}