/**
 * AES-256-GCM with associated data and HMAC-SHA-256 key commitment binding.
 * Envelope encryption in envelope.ts remains without AAD; testimony sub-shares use this module.
 */

import { createCipheriv, createDecipheriv, createHmac } from 'node:crypto';

import { AES_256_GCM, AES_GCM_IV_BYTES, AES_GCM_KEY_BYTES, HMAC_SHA256 } from './algorithms.ts';
import { securityErr, securityOk, type SecurityResult } from './errors.ts';
import { hmacSha256Hex } from './hmac.ts';
import { secureRandomBytes } from './random.ts';

export type AesGcmAdCiphertext = Readonly<{
  readonly ivBase64: string;
  readonly authTagBase64: string;
  readonly ciphertextBase64: string;
  readonly associatedDataBase64: string;
}>;

export function aesGcmEncryptWithAssociatedData(input: {
  readonly key: Buffer;
  readonly plaintext: Buffer;
  readonly associatedData: Buffer;
}): SecurityResult<AesGcmAdCiphertext> {
  if (input.key.length !== AES_GCM_KEY_BYTES) {
    return securityErr('UNSUPPORTED_ALGORITHM', 'AES-256-GCM requires a 32-byte key');
  }
  const iv = secureRandomBytes(AES_GCM_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', input.key, iv, { authTagLength: 16 });
  cipher.setAAD(input.associatedData);
  const ciphertext = Buffer.concat([cipher.update(input.plaintext), cipher.final()]);
  return securityOk(
    Object.freeze({
      ivBase64: iv.toString('base64'),
      authTagBase64: cipher.getAuthTag().toString('base64'),
      ciphertextBase64: ciphertext.toString('base64'),
      associatedDataBase64: input.associatedData.toString('base64'),
    }),
  );
}

export function aesGcmDecryptWithAssociatedData(input: {
  readonly key: Buffer;
  readonly record: AesGcmAdCiphertext;
}): SecurityResult<Buffer> {
  if (input.key.length !== AES_GCM_KEY_BYTES) {
    return securityErr('UNSUPPORTED_ALGORITHM', 'AES-256-GCM requires a 32-byte key');
  }
  const iv = Buffer.from(input.record.ivBase64, 'base64');
  const authTag = Buffer.from(input.record.authTagBase64, 'base64');
  const ciphertext = Buffer.from(input.record.ciphertextBase64, 'base64');
  const associatedData = Buffer.from(input.record.associatedDataBase64, 'base64');
  try {
    const decipher = createDecipheriv('aes-256-gcm', input.key, iv, { authTagLength: 16 });
    decipher.setAAD(associatedData);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return securityOk(plaintext);
  } catch {
    return securityErr(
      'AUTHENTICATION_FAILED',
      'AES-256-GCM with AAD authentication failed; ciphertext is untrusted',
    );
  }
}

/** HMAC-SHA-256 commitment to a testimony data key (public anchor only). */
export function testimonyDataKeyCommitment(input: {
  readonly commitmentKey: Buffer;
  readonly dataKey: Buffer;
  readonly domainTag: string;
}): string {
  const payload = Buffer.concat([
    Buffer.from(input.domainTag, 'utf8'),
    Buffer.from([0]),
    input.dataKey,
  ]);
  return createHmac('sha256', input.commitmentKey).update(payload).digest('hex');
}

export { HMAC_SHA256, hmacSha256Hex };