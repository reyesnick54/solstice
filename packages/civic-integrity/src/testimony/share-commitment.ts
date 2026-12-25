import { encodeBytes, encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';

export function testimonyShareCommitmentDigest(input: Readonly<{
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

export function verifyTestimonyShareCommitment(input: Readonly<{
  readonly custodianId: string;
  readonly x: number;
  readonly shareBytes: Uint8Array;
  readonly shareSalt: Uint8Array;
  readonly expectedDigest: string;
}>): boolean {
  return testimonyShareCommitmentDigest(input) === input.expectedDigest;
}