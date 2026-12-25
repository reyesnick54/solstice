import {
  aesGcmEncryptWithAadCommit,
  shamirSplitGf256,
  generateHybridKemKeyPair,
  sealEnvelopeHybridKem,
  AES_GCM_IV_BYTES,
} from '@solstice/security';

import { civicRecordDigest } from '../../codec/hash.ts';
import type { TestimonyPlaintextPayload } from '../plaintext.ts';
import type { TestimonyPublicCommitment, TestimonyMonthBucket } from '../types-public.ts';
import type { RandomBytesPort } from '../random-port.ts';
import { TESTIMONY_SHAMIR_SHARE_COUNT, TESTIMONY_SHAMIR_THRESHOLD } from '../params.ts';

export type SealedTestimonyBundle = Readonly<{
  readonly publicCommitment: TestimonyPublicCommitment;
  readonly hybridEnvelopeCiphertext: string;
}>;

function monthBucketFromUtc(iso: string): TestimonyMonthBucket {
  const d = iso.slice(0, 7);
  return d as TestimonyMonthBucket;
}

/** Partner-side seal: plaintext never leaves partner except inside ciphertext envelopes. */
export function sealTestimonyAtPartner(input: {
  readonly partnerId: string;
  readonly custodianSetId: string;
  readonly custodianSetVersion: number;
  readonly intakeAtUtc: string;
  readonly plaintext: TestimonyPlaintextPayload;
  readonly recipientPublicKey: Uint8Array;
  readonly keyId: string;
  readonly keyVersion: number;
  readonly random: RandomBytesPort;
}): SealedTestimonyBundle {
  const dek = input.random.randomBytes(32);
  const iv = input.random.randomBytes(AES_GCM_IV_BYTES);
  const aad = Buffer.from(
    JSON.stringify({
      partnerId: input.partnerId,
      custodianSetId: input.custodianSetId,
      custodianSetVersion: input.custodianSetVersion,
      monthBucket: monthBucketFromUtc(input.intakeAtUtc),
    }),
    'utf8',
  );
  const enc = aesGcmEncryptWithAadCommit({
    key: dek,
    plaintext: input.plaintext.narrativeUtf8,
    associatedData: Uint8Array.from(aad),
    iv,
  });
  if (!enc.ok) {
    throw new Error(enc.error.message);
  }
  shamirSplitGf256({
    secret: dek,
    threshold: TESTIMONY_SHAMIR_THRESHOLD,
    shareCount: TESTIMONY_SHAMIR_SHARE_COUNT,
    randomByte: () => input.random.randomBytes(1)[0]!,
  });
  const hybrid = sealEnvelopeHybridKem({
    keyId: input.keyId,
    keyVersion: input.keyVersion,
    purpose: 'DATA_ENCRYPTION',
    recipientPublicKey: input.recipientPublicKey,
    plaintext: Buffer.from(enc.value.ciphertext),
  });
  if (!hybrid.ok) {
    throw new Error(hybrid.error.message);
  }
  const commitmentBody = {
    partnerId: input.partnerId,
    custodianSetId: input.custodianSetId,
    custodianSetVersion: input.custodianSetVersion,
    monthBucket: monthBucketFromUtc(input.intakeAtUtc),
    ciphertextCommitment: civicRecordDigest('sunrey/civic/testimony_ciphertext/v1', {
      keyCommitment: Buffer.from(enc.value.keyCommitment).toString('hex'),
      iv: Buffer.from(enc.value.iv).toString('hex'),
    }),
  };
  const commitmentDigest = civicRecordDigest('sunrey/civic/testimony_commitment/v1', commitmentBody);
  return Object.freeze({
    publicCommitment: Object.freeze({
      commitmentDigest,
      partnerId: input.partnerId,
      custodianSetId: input.custodianSetId,
      custodianSetVersion: input.custodianSetVersion,
      monthBucket: monthBucketFromUtc(input.intakeAtUtc),
    }),
    hybridEnvelopeCiphertext: civicRecordDigest('sunrey/civic/testimony_hybrid_envelope/v1', hybrid.value),
  });
}

export { generateHybridKemKeyPair };