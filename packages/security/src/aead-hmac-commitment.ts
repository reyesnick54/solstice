/**
 * AES-256-GCM with associated data plus an HMAC-SHA-256 key commitment binding the ciphertext.
 */

import { createCipheriv, createDecipheriv, createHash, createHmac } from 'node:crypto';

import { AES_GCM_IV_BYTES, AES_GCM_KEY_BYTES, HMAC_SHA256 } from './algorithms.ts';
import type { SecurityResult } from './errors.ts';
import { securityErr, securityOk } from './errors.ts';
import { safeEqualHex, secureRandomBytes } from './random.ts';

export type AeadHmacCommitmentV1 = Readonly<{
  readonly schemaVersion: 'security.aead_hmac_commitment.v1';
  readonly iv: string;
  readonly authTag: string;
  readonly ciphertext: string;
  readonly keyCommitmentHex: string;
}>;

function deriveSubkeys(masterKey: Buffer): SecurityResult<{ encKey: Buffer; commitKey: Buffer }> {
  if (masterKey.length !== AES_GCM_KEY_BYTES) {
    return securityErr('INVALID_INPUT', 'master key must be 32 bytes');
  }
  const encKey = createHash('sha256').update(masterKey).update(Buffer.from('aead-enc/v1', 'utf8')).digest();
  const commitKey = createHash('sha256').update(masterKey).update(Buffer.from('hmac-commit/v1', 'utf8')).digest();
  return securityOk({ encKey, commitKey });
}

function commitmentPayload(input: {
  readonly encKey: Buffer;
  readonly iv: Buffer;
  readonly authTag: Buffer;
  readonly ciphertext: Buffer;
  readonly associatedData: Buffer;
}): Buffer {
  return Buffer.concat([
    input.encKey,
    input.iv,
    input.authTag,
    input.ciphertext,
    input.associatedData,
  ]);
}

export function sealAeadHmacCommitment(input: {
  readonly masterKey: Buffer;
  readonly plaintext: Buffer;
  readonly associatedData: Buffer;
}): SecurityResult<AeadHmacCommitmentV1> {
  const sub = deriveSubkeys(input.masterKey);
  if (!sub.ok) {
    return sub;
  }
  const enc = aesGcmEncryptWithAad(sub.value.encKey, input.plaintext, input.associatedData);
  if (!enc.ok) {
    return enc;
  }
  const commitHex = createHmac('sha256', sub.value.commitKey)
    .update(
      commitmentPayload({
        encKey: sub.value.encKey,
        iv: enc.value.iv,
        authTag: enc.value.authTag,
        ciphertext: enc.value.ciphertext,
        associatedData: input.associatedData,
      }),
    )
    .digest('hex');
  return securityOk(
    Object.freeze({
      schemaVersion: 'security.aead_hmac_commitment.v1',
      iv: enc.value.iv.toString('hex'),
      authTag: enc.value.authTag.toString('hex'),
      ciphertext: enc.value.ciphertext.toString('hex'),
      keyCommitmentHex: commitHex,
    }),
  );
}

export function openAeadHmacCommitment(input: {
  readonly masterKey: Buffer;
  readonly record: AeadHmacCommitmentV1;
  readonly associatedData: Buffer;
}): SecurityResult<Buffer> {
  const sub = deriveSubkeys(input.masterKey);
  if (!sub.ok) {
    return sub;
  }
  const iv = Buffer.from(input.record.iv, 'hex');
  const authTag = Buffer.from(input.record.authTag, 'hex');
  const ciphertext = Buffer.from(input.record.ciphertext, 'hex');
  const expectedCommit = createHmac('sha256', sub.value.commitKey)
    .update(
      commitmentPayload({
        encKey: sub.value.encKey,
        iv,
        authTag,
        ciphertext,
        associatedData: input.associatedData,
      }),
    )
    .digest('hex');
  if (!safeEqualHex(expectedCommit, input.record.keyCommitmentHex)) {
    return securityErr('AUTHENTICATION_FAILED', 'AEAD-HMAC key commitment mismatch');
  }
  return aesGcmDecryptWithAad(sub.value.encKey, iv, authTag, ciphertext, input.associatedData);
}

function aesGcmEncryptWithAad(
  key: Buffer,
  plaintext: Buffer,
  associatedData: Buffer,
): SecurityResult<{ iv: Buffer; authTag: Buffer; ciphertext: Buffer }> {
  if (key.length !== AES_GCM_KEY_BYTES) {
    return securityErr('UNSUPPORTED_ALGORITHM', 'AES-256-GCM requires a 32-byte key');
  }
  const iv = secureRandomBytes(AES_GCM_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  cipher.setAAD(associatedData);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return securityOk({ iv, authTag: cipher.getAuthTag(), ciphertext });
}

function aesGcmDecryptWithAad(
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
    const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
    decipher.setAAD(associatedData);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return securityOk(plaintext);
  } catch {
    return securityErr('AUTHENTICATION_FAILED', 'AES-256-GCM authentication failed');
  }
}

export const AEAD_HMAC_COMMITMENT_ALGORITHM = Object.freeze({
  encryption: 'AES-256-GCM',
  commitment: HMAC_SHA256,
});