/**
 * AES-256-GCM with associated data plus HMAC-SHA-256 key commitment (Wave 10 testimony packages).
 * Key commitment: HMAC-SHA-256 over (aad || iv || ciphertext || authTag) binds the data key.
 */

import { createCipheriv, createDecipheriv } from 'node:crypto';

import {
  AES_256_GCM,
  AES_GCM_IV_BYTES,
  AES_GCM_KEY_BYTES,
} from './algorithms.ts';
import { securityErr, securityOk, type SecurityResult } from './errors.ts';
import { hmacSha256Hex, verifyHmacSha256Hex } from './hmac.ts';
import { secureRandomBytes } from './random.ts';

export type AeadCommitCiphertext = Readonly<{
  readonly algorithm: typeof AES_256_GCM;
  readonly ivB64: string;
  readonly authTagB64: string;
  readonly ciphertextB64: string;
  readonly aadB64: string;
  readonly keyCommitmentHex: string;
}>;

export function aesGcmEncryptWithAadCommit(input: {
  readonly key: Buffer;
  readonly plaintext: Buffer;
  readonly associatedData: Buffer;
}): SecurityResult<AeadCommitCiphertext> {
  const { key, plaintext, associatedData } = input;
  if (key.length !== AES_GCM_KEY_BYTES) {
    return securityErr('UNSUPPORTED_ALGORITHM', 'AES-256-GCM requires a 32-byte key');
  }
  const iv = secureRandomBytes(AES_GCM_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  cipher.setAAD(associatedData);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const commitmentPayload = Buffer.concat([associatedData, iv, ciphertext, authTag]);
  const keyCommitmentHex = hmacSha256Hex(key, commitmentPayload);
  return securityOk({
    algorithm: AES_256_GCM,
    ivB64: iv.toString('base64'),
    authTagB64: authTag.toString('base64'),
    ciphertextB64: ciphertext.toString('base64'),
    aadB64: associatedData.toString('base64'),
    keyCommitmentHex,
  });
}

export function aesGcmDecryptWithAadCommit(input: {
  readonly key: Buffer;
  readonly sealed: AeadCommitCiphertext;
}): SecurityResult<Buffer> {
  const { key, sealed } = input;
  if (key.length !== AES_GCM_KEY_BYTES) {
    return securityErr('UNSUPPORTED_ALGORITHM', 'AES-256-GCM requires a 32-byte key');
  }
  const iv = Buffer.from(sealed.ivB64, 'base64');
  const authTag = Buffer.from(sealed.authTagB64, 'base64');
  const ciphertext = Buffer.from(sealed.ciphertextB64, 'base64');
  const associatedData = Buffer.from(sealed.aadB64, 'base64');
  const commitmentPayload = Buffer.concat([associatedData, iv, ciphertext, authTag]);
  if (!verifyHmacSha256Hex(key, commitmentPayload, sealed.keyCommitmentHex)) {
    return securityErr('AUTHENTICATION_FAILED', 'testimony key commitment mismatch');
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
    decipher.setAAD(associatedData);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return securityOk(plaintext);
  } catch {
    return securityErr('AUTHENTICATION_FAILED', 'AES-256-GCM authentication failed');
  }
}