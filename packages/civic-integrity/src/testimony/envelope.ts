/**
 * Partner-side testimony envelope (P10.3): AES-256-GCM-AAD ciphertext + HMAC key commitment.
 * Plaintext never appears in public fields.
 */

import { createHash } from 'node:crypto';

import {
  aesGcmDecryptWithAssociatedData,
  aesGcmEncryptWithAssociatedData,
  generateDek,
  testimonyDataKeyCommitment,
  verifyTestimonyDataKeyCommitment,
  type SecurityResult,
  securityErr,
  securityOk,
} from '@solstice/security';
import { encodeBytes, encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import { assertTestimonyVaultDisabledForWave10 } from './flags.ts';
import { testimonyPlaintext, type TestimonyPlaintext } from './plaintext.ts';
import {
  TESTIMONY_PUBLIC_ARTIFACT_SCHEMA,
  type TestimonyPublicAnchorV1,
  validateTestimonyPublicAnchor,
} from './public-artifact.ts';
import { encodeTestimonyEncryptionAad, encodeTestimonyKeyBindingContext } from './wire.ts';

export const TESTIMONY_PARTNER_ENVELOPE_SCHEMA = 'cip.testimony.partner_envelope.v1' as const;

export type TestimonyCiphertextRecordV1 = Readonly<{
  readonly ivBase64: string;
  readonly authTagBase64: string;
  readonly ciphertextBase64: string;
}>;

export type TestimonyPartnerEnvelopeV1 = Readonly<{
  readonly schema: typeof TESTIMONY_PARTNER_ENVELOPE_SCHEMA;
  readonly testimonyId: string;
  readonly partnerId: string;
  readonly custodianSetId: string;
  readonly custodianSetVersion: number;
  readonly monthBucket: string;
  readonly contentSaltBase64: string;
  readonly testimonyCommitmentDigest: string;
  readonly dataKeyCommitmentBase64: string;
  readonly ciphertext: TestimonyCiphertextRecordV1;
}>;

export type TestimonyIntakeBundleV1 = Readonly<{
  readonly publicAnchor: TestimonyPublicAnchorV1;
  readonly partnerEnvelope: TestimonyPartnerEnvelopeV1;
  readonly dataKeyBase64: string;
}>;

function testimonyContentCommitmentDigest(input: Readonly<{
  readonly partnerId: string;
  readonly monthBucket: string;
  readonly contentSalt: Uint8Array;
  readonly plaintextSha256: Uint8Array;
}>): string {
  const payload = Buffer.concat([
    encodeString(input.partnerId),
    encodeString(input.monthBucket),
    encodeBytes(input.contentSalt),
    encodeBytes(input.plaintextSha256),
  ]);
  return civicDomainDigest('sunrey/civic/testimony_content_commit/v1', payload);
}

export function sealTestimonyAtPartner(input: Readonly<{
  readonly testimonyId: string;
  readonly partnerId: string;
  readonly custodianSetId: string;
  readonly custodianSetVersion: number;
  readonly monthBucket: string;
  readonly commitmentKey: Uint8Array;
  readonly contentSalt: Uint8Array;
  readonly plaintext: TestimonyPlaintext;
}>): TestimonyIntakeBundleV1 {
  assertTestimonyVaultDisabledForWave10();
  if (input.commitmentKey.length !== 32) {
    throw new RangeError('commitmentKey must be 32 bytes');
  }
  if (input.contentSalt.length !== 32) {
    throw new RangeError('contentSalt must be 32 bytes');
  }
  const plaintextSha256 = createHash('sha256').update(input.plaintext.bytes).digest();
  const testimonyCommitmentDigest = testimonyContentCommitmentDigest({
    partnerId: input.partnerId,
    monthBucket: input.monthBucket,
    contentSalt: input.contentSalt,
    plaintextSha256,
  });
  const dataKey = generateDek();
  const bindingContext = encodeTestimonyKeyBindingContext({
    testimonyId: input.testimonyId,
    partnerId: input.partnerId,
    custodianSetId: input.custodianSetId,
    custodianSetVersion: input.custodianSetVersion,
    monthBucket: input.monthBucket,
    testimonyCommitmentDigest,
  });
  const commitMac = testimonyDataKeyCommitment(
    Buffer.from(input.commitmentKey),
    dataKey,
    bindingContext,
  );
  if (!commitMac.ok) {
    throw new Error(commitMac.error.message);
  }
  const encryptionAad = encodeTestimonyEncryptionAad({
    testimonyId: input.testimonyId,
    partnerId: input.partnerId,
    custodianSetId: input.custodianSetId,
    custodianSetVersion: input.custodianSetVersion,
    monthBucket: input.monthBucket,
  });
  const sealed = aesGcmEncryptWithAssociatedData(
    dataKey,
    Buffer.from(input.plaintext.bytes),
    encryptionAad,
  );
  if (!sealed.ok) {
    throw new Error(sealed.error.message);
  }
  const partnerEnvelope: TestimonyPartnerEnvelopeV1 = Object.freeze({
    schema: TESTIMONY_PARTNER_ENVELOPE_SCHEMA,
    testimonyId: input.testimonyId,
    partnerId: input.partnerId,
    custodianSetId: input.custodianSetId,
    custodianSetVersion: input.custodianSetVersion,
    monthBucket: input.monthBucket,
    contentSaltBase64: Buffer.from(input.contentSalt).toString('base64'),
    testimonyCommitmentDigest,
    dataKeyCommitmentBase64: commitMac.value.toString('base64'),
    ciphertext: Object.freeze({
      ivBase64: sealed.value.iv.toString('base64'),
      authTagBase64: sealed.value.authTag.toString('base64'),
      ciphertextBase64: sealed.value.ciphertext.toString('base64'),
    }),
  });
  const publicAnchor: TestimonyPublicAnchorV1 = Object.freeze({
    schema: TESTIMONY_PUBLIC_ARTIFACT_SCHEMA,
    testimonyCommitmentDigest,
    partnerId: input.partnerId,
    custodianSetId: input.custodianSetId,
    custodianSetVersion: input.custodianSetVersion,
    monthBucket: input.monthBucket,
  });
  validateTestimonyPublicAnchor(publicAnchor);
  return Object.freeze({
    publicAnchor,
    partnerEnvelope,
    dataKeyBase64: dataKey.toString('base64'),
  });
}

export function openTestimonyPlaintextAtPartner(
  envelope: TestimonyPartnerEnvelopeV1,
  dataKey: Uint8Array,
  commitmentKey: Uint8Array,
): SecurityResult<TestimonyPlaintext> {
  const bindingContext = encodeTestimonyKeyBindingContext({
    testimonyId: envelope.testimonyId,
    partnerId: envelope.partnerId,
    custodianSetId: envelope.custodianSetId,
    custodianSetVersion: envelope.custodianSetVersion,
    monthBucket: envelope.monthBucket,
    testimonyCommitmentDigest: envelope.testimonyCommitmentDigest,
  });
  const verified = verifyTestimonyDataKeyCommitment(
    Buffer.from(commitmentKey),
    dataKey,
    bindingContext,
    Buffer.from(envelope.dataKeyCommitmentBase64, 'base64'),
  );
  if (!verified.ok) {
    return verified;
  }
  const encryptionAad = encodeTestimonyEncryptionAad({
    testimonyId: envelope.testimonyId,
    partnerId: envelope.partnerId,
    custodianSetId: envelope.custodianSetId,
    custodianSetVersion: envelope.custodianSetVersion,
    monthBucket: envelope.monthBucket,
  });
  const opened = aesGcmDecryptWithAssociatedData(
    Buffer.from(dataKey),
    Buffer.from(envelope.ciphertext.ivBase64, 'base64'),
    Buffer.from(envelope.ciphertext.authTagBase64, 'base64'),
    Buffer.from(envelope.ciphertext.ciphertextBase64, 'base64'),
    encryptionAad,
  );
  if (!opened.ok) {
    return opened;
  }
  const contentSalt = Buffer.from(envelope.contentSaltBase64, 'base64');
  if (contentSalt.length !== 32) {
    return securityErr('CIPHERTEXT_MALFORMED', 'contentSalt must be 32 bytes');
  }
  const plaintextSha256 = createHash('sha256').update(opened.value).digest();
  const expectedCommitment = testimonyContentCommitmentDigest({
    partnerId: envelope.partnerId,
    monthBucket: envelope.monthBucket,
    contentSalt,
    plaintextSha256,
  });
  if (expectedCommitment !== envelope.testimonyCommitmentDigest) {
    return securityErr('AUTHENTICATION_FAILED', 'testimony content commitment mismatch');
  }
  return securityOk(testimonyPlaintext(opened.value));
}