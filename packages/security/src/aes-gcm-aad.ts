/**
 * AES-256-GCM with associated data (NIST SP 800-38D).
 * Wave 10 testimony vault: binds ciphertext to canonical context bytes without encrypting them.
 */

import { createCipheriv, createDecipheriv } from 'node:crypto';

import { AES_256_GCM, AES_GCM_IV_BYTES, AES_GCM_KEY_BYTES } from './algorithms.ts';
import { securityErr, securityOk, type SecurityResult } from './errors.ts';
import { secureRandomBytes } from './random.ts';

export function aesGcmEncryptWithAssociatedData(
  key: Buffer,
  plaintext: Buffer,
  associatedData: Buffer,
): SecurityResult<{ iv: Buffer; authTag: Buffer; ciphertext: Buffer }> {
  if (key.length !== AES_GCM_KEY_BYTES) {
    return securityErr('UNSUPPORTED_ALGORITHM', 'AES-256-GCM requires a 32-byte key');
  }
  const iv = secureRandomBytes(AES_GCM_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(associatedData);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return securityOk({ iv, authTag: cipher.getAuthTag(), ciphertext });
}

export function aesGcmDecryptWithAssociatedData(
  key: Buffer,
  iv: Buffer,
  authTag: Buffer,
  ciphertext: Buffer,
  associatedData: Buffer,
): SecurityResult<Buffer> {
  if (key.length !== AES_GCM_KEY_BYTES) {
    return securityErr('UNSUPPORTED_ALGORITHM', 'AES-256-GCM requires a 32-byte key');
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(associatedData);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return securityOk(plaintext);
  } catch {
    return securityErr(
      'AUTHENTICATION_FAILED',
      'AES-256-GCM authentication failed; ciphertext is untrusted',
    );
  }
}

export { AES_256_GCM };