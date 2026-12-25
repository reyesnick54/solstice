import { asPartnerId, asMonthBucket, type PartnerId } from '../types.ts';
import {
  digestTestimonyCiphertextEnvelope,
  generateTestimonyDataKey,
  sealTestimonyCiphertext,
  type TestimonyCiphertextV1,
} from '../crypto/envelope.ts';
import { sealTestimonyPlaintext, type TestimonyPlaintext, type TestimonyPlaintextInput } from '../plaintext.ts';
import type { TestimonyCommitmentV1 } from '../types.ts';
import { TESTIMONY_COMMITMENT_SCHEMA } from '../types.ts';

export type PartnerSealedTestimony = Readonly<{
  readonly partnerId: PartnerId;
  readonly plaintext: TestimonyPlaintext;
  readonly dataKey: Buffer;
  readonly ciphertext: TestimonyCiphertextV1;
  readonly commitment: TestimonyCommitmentV1;
}>;

/** Partner-side seal for simulation and conformance tests only. */
export function partnerSealTestimony(input: {
  readonly partnerId: string;
  readonly body: TestimonyPlaintextInput;
  readonly commitmentSalt: string;
  readonly anchoredAtUtc?: string | null;
}): PartnerSealedTestimony {
  const partnerId = asPartnerId(input.partnerId);
  const plaintext = sealTestimonyPlaintext(input.body);
  asMonthBucket(plaintext.monthBucket);
  const dataKey = generateTestimonyDataKey();
  const ciphertext = sealTestimonyCiphertext({
    dataKey,
    plaintext,
    commitmentSalt: input.commitmentSalt,
  });
  const commitment: TestimonyCommitmentV1 = Object.freeze({
    schemaId: TESTIMONY_COMMITMENT_SCHEMA,
    partnerId,
    monthBucket: plaintext.monthBucket,
    regionIso3166_2: plaintext.regionIso3166_2,
    categoryCode: plaintext.categoryCode,
    ciphertextDigest: digestTestimonyCiphertextEnvelope(ciphertext),
    anchoredAtUtc: input.anchoredAtUtc ?? null,
  });
  return Object.freeze({ partnerId, plaintext, dataKey, ciphertext, commitment });
}