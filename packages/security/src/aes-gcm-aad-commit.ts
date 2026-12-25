/**
 * AES-256-GCM with associated data plus HMAC-SHA-256 key commitment.
 * Associated data binds purpose and public metadata; HMAC commits to the DEK.
 */

import { createCipheriv, createDecipheriv, createHmac } from 'node:crypto';

import { AES_GCM_IV_BYTES, AES_GCM_KEY_BYTES, HMAC_KEY_BYTES } from './algorithms.ts';
import { securityErr, securityOk, type SecurityResult } from './errors.ts';

export type AesGcmAadCiphertext = Readonly<{
  readonly iv: Uint8Array;
  readonly authTag: Uint8Array;
  readonly ciphertext: Uint8Array;
  readonly keyCommitment: Uint8Array;
}>;

export function aesGcmEncryptWithAadCommit(input: {
  readonly key: Uint8Array;
  readonly plaintext: Uint8Array;
  readonly associatedData: Uint8Array;
  readonly iv: Uint8Array;
}): SecurityResult<AesGcmAadCiphertext> {
  if (input.key.length !== AES_GCM_KEY_BYTES) {
    return securityErr('UNSUPPORTED_ALGORITHM', 'AES-256-GCM requires a 32-byte key');
  }
  if (input.iv.length !== AES_GCM_IV_BYTES) {
    return securityErr('UNSUPPORTED_ALGORITHM', 'AES-GCM IV must be 12 bytes');
  }
  const cipher = createCipheriv('aes-256-gcm', input.key, input.iv, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(input.associatedData));
  const ciphertext = Buffer.concat([cipher.update(input.plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const hmac = createHmac('sha256', Buffer.alloc(HMAC_KEY_BYTES));
  hmac.update(Buffer.from(input.key));
  hmac.update(Buffer.from(input.associatedData));
  hmac.update(ciphertext);
  hmac.update(authTag);
  return securityOk({
    iv: Uint8Array.from(input.iv),
    authTag: Uint8Array.from(authTag),
    ciphertext: Uint8Array.from(ciphertext),
    keyCommitment: Uint8Array.from(hmac.digest()),
  });
}

export function aesGcmDecryptWithAadCommit(input: {
  readonly key: Uint8Array;
  readonly associatedData: Uint8Array;
  readonly record: AesGcmAadCiphertext;
}): SecurityResult<Uint8Array> {
  const hmac = createHmac('sha256', Buffer.alloc(HMAC_KEY_BYTES));
  hmac.update(Buffer.from(input.key));
  hmac.update(Buffer.from(input.associatedData));
  hmac.update(Buffer.from(input.record.ciphertext));
  hmac.update(Buffer.from(input.record.authTag));
  const expected = hmac.digest();
  if (!timingSafeEqual(expected, Buffer.from(input.record.keyCommitment))) {
    return securityErr('AUTHENTICATION_FAILED', 'key commitment mismatch');
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', input.key, input.record.iv, { authTagLength: 16 });
    decipher.setAAD(Buffer.from(input.associatedData));
    decipher.setAuthTag(Buffer.from(input.record.authTag));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(input.record.ciphertext)),
      decipher.final(),
    ]);
    return securityOk(Uint8Array.from(plaintext));
  } catch {
    return securityErr('AUTHENTICATION_FAILED', 'AES-GCM-AAD authentication failed');
  }
}

function timingSafeEqual(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}