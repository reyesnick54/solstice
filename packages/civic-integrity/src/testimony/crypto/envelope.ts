import { createHash } from 'node:crypto';

import {
  aesGcmDecrypt,
  aesGcmEncrypt,
  type DataKey,
  generateDek,
  hmacSha256Hex,
  verifyHmacSha256Hex,
} from '@solstice/security';

import {
  parseTestimonyPlaintextJson,
  sealTestimonyPlaintext,
  type TestimonyPlaintext,
} from '../plaintext.ts';

export const TESTIMONY_CIPHERTEXT_SCHEMA = 'sunrey.civic_integrity.testimony.ciphertext.v1' as const;

export type TestimonyCiphertextV1 = Readonly<{
  readonly schemaId: typeof TESTIMONY_CIPHERTEXT_SCHEMA;
  readonly iv: string;
  readonly authTag: string;
  readonly ciphertext: string;
  /** HMAC-SHA-256 over the raw 32-byte DEK (key commitment). */
  readonly keyCommitmentHex: string;
}>;

export type TestimonyDataKey = DataKey;

function commitmentKey(commitmentSalt: string): Buffer {
  return createHash('sha256').update(`sunrey/civic/testimony/key-commitment/v1\0${commitmentSalt}`, 'utf8').digest();
}

export function sealTestimonyCiphertext(input: {
  readonly dataKey: Buffer;
  readonly plaintext: TestimonyPlaintext;
  readonly commitmentSalt: string;
}): TestimonyCiphertextV1 {
  if (input.dataKey.length !== 32) {
    throw new TypeError('data key must be 32 bytes');
  }
  const body = Buffer.from(
    JSON.stringify({
      schemaId: input.plaintext.schemaId,
      categoryCode: input.plaintext.categoryCode,
      regionIso3166_2: input.plaintext.regionIso3166_2,
      monthBucket: input.plaintext.monthBucket,
      witnessToken: input.plaintext.witnessToken,
    }),
    'utf8',
  );
  const sealed = aesGcmEncrypt(input.dataKey, body);
  if (!sealed.ok) {
    throw new TypeError(sealed.reason);
  }
  const keyCommitmentHex = hmacSha256Hex(commitmentKey(input.commitmentSalt), input.dataKey);
  return Object.freeze({
    schemaId: TESTIMONY_CIPHERTEXT_SCHEMA,
    iv: sealed.value.iv.toString('base64'),
    authTag: sealed.value.authTag.toString('base64'),
    ciphertext: sealed.value.ciphertext.toString('base64'),
    keyCommitmentHex,
  });
}

export function openTestimony(
  dataKey: Buffer,
  ciphertext: TestimonyCiphertextV1,
  commitmentSalt: string,
): TestimonyPlaintext {
  if (ciphertext.schemaId !== TESTIMONY_CIPHERTEXT_SCHEMA) {
    throw new TypeError('unsupported testimony ciphertext schema');
  }
  if (!verifyHmacSha256Hex(commitmentKey(commitmentSalt), dataKey, ciphertext.keyCommitmentHex)) {
    throw new TypeError('testimony key commitment mismatch');
  }
  const opened = aesGcmDecrypt(
    dataKey,
    Buffer.from(ciphertext.iv, 'base64'),
    Buffer.from(ciphertext.authTag, 'base64'),
    Buffer.from(ciphertext.ciphertext, 'base64'),
  );
  if (!opened.ok) {
    throw new TypeError(opened.reason);
  }
  const parsed = parseTestimonyPlaintextJson(opened.value.toString('utf8'));
  return sealTestimonyPlaintext(parsed);
}

export function generateTestimonyDataKey(): Buffer {
  return generateDek();
}

export function digestTestimonyCiphertextEnvelope(ciphertext: TestimonyCiphertextV1): string {
  const canonical = Buffer.from(
    JSON.stringify({
      schemaId: ciphertext.schemaId,
      iv: ciphertext.iv,
      authTag: ciphertext.authTag,
      ciphertext: ciphertext.ciphertext,
      keyCommitmentHex: ciphertext.keyCommitmentHex,
    }),
    'utf8',
  );
  return createHash('sha256').update(canonical).digest('hex');
}