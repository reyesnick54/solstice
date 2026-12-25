/**
 * Shamir 3-of-5 custody for testimony data keys (Wave 10 P10.4).
 */

import {
  secureRandomBytes,
  shamirCombineShares,
  shamirSplitSecret,
  verifyTestimonyDataKeyCommitment,
  type SecurityResult,
  type ShamirShare,
} from '@solstice/security';
import type { HybridKemAadEncryptedEnvelope } from '@solstice/security';

import type { TestimonyIntakeBundleV1, TestimonyPartnerEnvelopeV1 } from './envelope.ts';
import { encodeTestimonyKeyBindingContext, encodeTestimonyShareHybridAad } from './wire.ts';
import { sealTestimonyHybridShare, openTestimonyHybridShare } from './hybrid-seal.ts';
import type { CustodianSetV1 } from './custodian-sets.ts';
import { validateCustodianSet } from './custodian-sets.ts';
import {
  testimonyWrappedShareCommitmentDigest,
  verifyTestimonyWrappedShareCommitment,
} from './share-commitment.ts';

export const KEY_CUSTODY_SCHEME_SHAMIR_3_OF_5 = 'SHAMIR_3_OF_5' as const;

export type KeyCustodyScheme = typeof KEY_CUSTODY_SCHEME_SHAMIR_3_OF_5;

export type WrappedTestimonyShareV1 = Readonly<{
  readonly custodianId: string;
  readonly x: number;
  readonly shareCommitmentDigest: string;
  readonly shareSaltBase64: string;
  readonly wrappedShare: HybridKemAadEncryptedEnvelope;
}>;

export type TestimonyCustodiedEnvelopeV1 = Readonly<{
  readonly schema: 'cip.testimony.custodied_envelope.v1';
  readonly custodyScheme: KeyCustodyScheme;
  readonly partnerEnvelope: TestimonyPartnerEnvelopeV1;
  readonly wrappedShares: readonly WrappedTestimonyShareV1[];
}>;

const THRESHOLD = 3;

const SHARE_INDEXES = [1, 2, 3, 4, 5] as const;

function splitDataKey(dataKey: Uint8Array): readonly ShamirShare[] {
  const split = shamirSplitSecret({
    secret: dataKey,
    threshold: THRESHOLD,
    shareIndexes: [...SHARE_INDEXES],
    randomBytes: { randomBytes: (n) => secureRandomBytes(n) },
  });
  if (!split.ok) {
    throw new Error(split.error.message);
  }
  return split.value.shares;
}

function combineShares(shares: readonly ShamirShare[]): Uint8Array {
  const combined = shamirCombineShares({ shares, threshold: THRESHOLD });
  if (!combined.ok) {
    throw new Error(combined.error.message);
  }
  return combined.value;
}

export function applyShamirCustodyToIntake(input: Readonly<{
  readonly intake: TestimonyIntakeBundleV1;
  readonly custodianSet: CustodianSetV1;
  readonly shareSalts: Readonly<Record<string, Uint8Array>>;
}>): TestimonyCustodiedEnvelopeV1 {
  validateCustodianSet(input.custodianSet);
  if (input.custodianSet.custodianSetId !== input.intake.partnerEnvelope.custodianSetId) {
    throw new Error('custodian set id mismatch');
  }
  if (input.custodianSet.version !== input.intake.partnerEnvelope.custodianSetVersion) {
    throw new Error('custodian set version mismatch');
  }
  const dataKey = Buffer.from(input.intake.dataKeyBase64, 'base64');
  const shares = splitDataKey(dataKey);
  const xToCustodian = new Map(input.custodianSet.custodians.map((c) => [c.x, c]));
  const wrappedShares: WrappedTestimonyShareV1[] = [];
  for (const share of shares) {
    const x = share.x;
    const custodian = xToCustodian.get(x);
    if (!custodian) {
      throw new Error(`no custodian for share x=${x}`);
    }
    const shareSalt = input.shareSalts[custodian.custodianId];
    if (!shareSalt || shareSalt.length !== 32) {
      throw new Error(`missing share salt for ${custodian.custodianId}`);
    }
    const shareCommitmentDigest = testimonyWrappedShareCommitmentDigest({
      custodianId: custodian.custodianId,
      x,
      shareBytes: share.y,
      shareSalt,
    });
    const aad = encodeTestimonyShareHybridAad({
      testimonyId: input.intake.partnerEnvelope.testimonyId,
      custodianId: custodian.custodianId,
      x,
      custodianSetId: input.custodianSet.custodianSetId,
      version: input.custodianSet.version,
    });
    const wrappedShare = sealTestimonyHybridShare({
      keyId: custodian.custodianId,
      keyVersion: input.custodianSet.version,
      purpose: 'DATA_ENCRYPTION',
      recipientPublicKey: custodian.kemPublicKey,
      shareBytes: share.y,
      associatedData: aad,
    });
    wrappedShares.push(
      Object.freeze({
        custodianId: custodian.custodianId,
        x,
        shareCommitmentDigest,
        shareSaltBase64: Buffer.from(shareSalt).toString('base64'),
        wrappedShare,
      }),
    );
  }
  return Object.freeze({
    schema: 'cip.testimony.custodied_envelope.v1',
    custodyScheme: KEY_CUSTODY_SCHEME_SHAMIR_3_OF_5,
    partnerEnvelope: input.intake.partnerEnvelope,
    wrappedShares: Object.freeze(wrappedShares),
  });
}

export function verifyCustodianShareOnReceipt(
  wrapped: WrappedTestimonyShareV1,
  shareBytes: Uint8Array,
): boolean {
  return verifyTestimonyWrappedShareCommitment({
    custodianId: wrapped.custodianId,
    x: wrapped.x,
    shareBytes,
    shareSalt: Buffer.from(wrapped.shareSaltBase64, 'base64'),
    expectedDigest: wrapped.shareCommitmentDigest,
  });
}

export function openCustodianShare(input: Readonly<{
  readonly wrapped: WrappedTestimonyShareV1;
  readonly custodianSecretKey: Uint8Array;
  readonly testimonyId: string;
  readonly custodianSetId: string;
  readonly version: number;
}>): Uint8Array {
  const aad = encodeTestimonyShareHybridAad({
    testimonyId: input.testimonyId,
    custodianId: input.wrapped.custodianId,
    x: input.wrapped.x,
    custodianSetId: input.custodianSetId,
    version: input.version,
  });
  if (Buffer.from(input.wrapped.wrappedShare.associatedDataBase64, 'base64').compare(aad) !== 0) {
    throw new Error('wrapped share associated data mismatch');
  }
  const shareBytes = openTestimonyHybridShare(input.custodianSecretKey, input.wrapped.wrappedShare);
  if (!verifyCustodianShareOnReceipt(input.wrapped, shareBytes)) {
    throw new Error('share commitment verification failed');
  }
  return shareBytes;
}

export function reconstructDataKeyFromShares(shares: readonly ShamirShare[]): Uint8Array {
  return combineShares(shares);
}

export function verifyReconstructedDataKeyAgainstEnvelope(input: Readonly<{
  readonly partnerEnvelope: TestimonyPartnerEnvelopeV1;
  readonly dataKey: Uint8Array;
  readonly commitmentKey: Uint8Array;
}>): SecurityResult<void> {
  const bindingContext = encodeTestimonyKeyBindingContext({
    testimonyId: input.partnerEnvelope.testimonyId,
    partnerId: input.partnerEnvelope.partnerId,
    custodianSetId: input.partnerEnvelope.custodianSetId,
    custodianSetVersion: input.partnerEnvelope.custodianSetVersion,
    monthBucket: input.partnerEnvelope.monthBucket,
    testimonyCommitmentDigest: input.partnerEnvelope.testimonyCommitmentDigest,
  });
  return verifyTestimonyDataKeyCommitment(
    Buffer.from(input.commitmentKey),
    input.dataKey,
    bindingContext,
    Buffer.from(input.partnerEnvelope.dataKeyCommitmentBase64, 'base64'),
  );
}

export type ShareIdentificationResult = Readonly<{
  readonly quorumSecret: Uint8Array;
  readonly badShareX?: number;
}>;

export function reconstructWithShareDiagnosis(
  shares: readonly ShamirShare[],
  threshold: number,
): ShareIdentificationResult {
  if (shares.length < threshold) {
    throw new RangeError('insufficient shares');
  }
  const combos =
    threshold === 3 ? combinations3(shares) : [shares.slice(0, threshold) as ShamirShare[]];
  const results = combos.map((combo) => ({
    combo,
    secret: combineShares(combo),
  }));
  const tally = new Map<string, Uint8Array>();
  const counts = new Map<string, number>();
  for (const row of results) {
    const key = Buffer.from(row.secret).toString('hex');
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!tally.has(key)) {
      tally.set(key, row.secret);
    }
  }
  const majorityEntry = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]!;
  const quorumSecret = tally.get(majorityEntry[0])!;
  const minority = results.filter((row) => !buffersEqual(row.secret, quorumSecret));
  if (minority.length === 0) {
    return { quorumSecret };
  }
  const countByX = new Map<number, number>();
  for (const row of minority) {
    for (const share of row.combo) {
      countByX.set(share.x, (countByX.get(share.x) ?? 0) + 1);
    }
  }
  let badShareX: number | undefined;
  for (const [x, count] of countByX) {
    if (count === minority.length) {
      badShareX = x;
    }
  }
  if (badShareX === undefined) {
    return { quorumSecret };
  }
  return { quorumSecret, badShareX };
}

function combinations3(shares: readonly ShamirShare[]): ShamirShare[][] {
  const out: ShamirShare[][] = [];
  for (let a = 0; a < shares.length; a += 1) {
    for (let b = a + 1; b < shares.length; b += 1) {
      for (let c = b + 1; c < shares.length; c += 1) {
        out.push([shares[a]!, shares[b]!, shares[c]!]);
      }
    }
  }
  return out;
}

function buffersEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}