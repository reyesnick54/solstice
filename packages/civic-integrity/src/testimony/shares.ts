/**
 * Byte-wise Shamir shares for testimony data keys (3-of-5). Primitives in @solstice/security.
 */

import {
  shamirCombineShares,
  shamirSplitSecret,
  type ShamirShare,
  type RandomBytesPort,
} from '@solstice/security';

import {
  TESTIMONY_CUSTODIAN_SHARE_INDEXES,
  TESTIMONY_DATA_KEY_BYTES,
  TESTIMONY_SHARE_THRESHOLD,
} from './constants.ts';
import { testimonyDataKeyDigest } from './key-commitment.ts';

export type TestimonyCustodianShare = Readonly<{
  readonly custodianId: string;
  readonly setVersion: number;
  readonly shareIndex: number;
  readonly shareBytes: Uint8Array;
}>;

export function splitTestimonyDataKey(input: {
  readonly dataKey: Uint8Array;
  readonly custodianIds: readonly string[];
  readonly setVersion: number;
  readonly randomBytes?: RandomBytesPort;
}): Readonly<{
  readonly keyCommitmentDigest: string;
  readonly shares: readonly TestimonyCustodianShare[];
}> {
  if (input.dataKey.length !== TESTIMONY_DATA_KEY_BYTES) {
    throw new Error('testimony data key must be 32 bytes');
  }
  if (input.custodianIds.length !== TESTIMONY_CUSTODIAN_SHARE_INDEXES.length) {
    throw new Error('testimony custodian count must be five');
  }
  const split = shamirSplitSecret({
    secret: input.dataKey,
    threshold: TESTIMONY_SHARE_THRESHOLD,
    shareIndexes: [...TESTIMONY_CUSTODIAN_SHARE_INDEXES],
    ...(input.randomBytes !== undefined ? { randomBytes: input.randomBytes } : {}),
  });
  if (!split.ok) {
    throw new Error(split.error.message);
  }
  const shares: TestimonyCustodianShare[] = [];
  for (let i = 0; i < input.custodianIds.length; i += 1) {
    const shamir = split.value.shares[i]!;
    shares.push(
      Object.freeze({
        custodianId: input.custodianIds[i]!,
        setVersion: input.setVersion,
        shareIndex: shamir.x,
        shareBytes: shamir.y,
      }),
    );
  }
  return Object.freeze({
    keyCommitmentDigest: testimonyDataKeyDigest(input.dataKey),
    shares: Object.freeze(shares),
  });
}

export function testimonySharesToShamir(shares: readonly TestimonyCustodianShare[]): ShamirShare[] {
  return shares.map((s) => Object.freeze({ x: s.shareIndex, y: s.shareBytes }));
}

let testimonyCombineInvocationCount = 0;

export function __testResetTestimonyCombineSpy(): void {
  testimonyCombineInvocationCount = 0;
}

export function __testTestimonyCombineInvocationCount(): number {
  return testimonyCombineInvocationCount;
}

export function combineTestimonySharesForVerification(input: {
  readonly shares: readonly TestimonyCustodianShare[];
}): Uint8Array {
  testimonyCombineInvocationCount += 1;
  if (input.shares.length < TESTIMONY_SHARE_THRESHOLD) {
    throw new Error('insufficient shares');
  }
  const shamir = testimonySharesToShamir(input.shares.slice(0, TESTIMONY_SHARE_THRESHOLD));
  const combined = shamirCombineShares({ shares: shamir, threshold: TESTIMONY_SHARE_THRESHOLD });
  if (!combined.ok) {
    throw new Error(combined.error.message);
  }
  return combined.value;
}