import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const AES_GCM_KEY_BYTES = 32;
const IV_BYTES = 12;

export type DeviceMessageKey = {
  readonly keyBase64: string;
  readonly fingerprint: string;
};

export function fingerprintKey(key: Buffer): string {
  return createHmac('sha256', Buffer.from('sunrey.nexus.inbox.key-fingerprint.v1'))
    .update(key)
    .digest('hex')
    .slice(0, 32);
}

export function generateDeviceMessageKey(): DeviceMessageKey {
  const key = randomBytes(AES_GCM_KEY_BYTES);
  return {
    keyBase64: key.toString('base64'),
    fingerprint: fingerprintKey(key),
  };
}

export type AesGcmCiphertext = {
  readonly ciphertextBase64: string;
  readonly ivBase64: string;
  readonly authTagBase64: string;
};

export function aesGcmEncrypt(keyBase64: string, plaintextUtf8: string): AesGcmCiphertext {
  const key = Buffer.from(keyBase64, 'base64');
  if (key.length !== AES_GCM_KEY_BYTES) {
    throw new Error('invalid device message key length');
  }
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintextUtf8, 'utf8'), cipher.final()]);
  return {
    ciphertextBase64: ciphertext.toString('base64'),
    ivBase64: iv.toString('base64'),
    authTagBase64: cipher.getAuthTag().toString('base64'),
  };
}

export function aesGcmDecrypt(keyBase64: string, payload: AesGcmCiphertext): string | null {
  try {
    const key = Buffer.from(keyBase64, 'base64');
    const iv = Buffer.from(payload.ivBase64, 'base64');
    const authTag = Buffer.from(payload.authTagBase64, 'base64');
    const ciphertext = Buffer.from(payload.ciphertextBase64, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plain.toString('utf8');
  } catch {
    return null;
  }
}

export function packCiphertext(payload: AesGcmCiphertext): { ciphertextBase64: string; contentAuthTagBase64: string } {
  const packed = Buffer.concat([
    Buffer.from(payload.ivBase64, 'utf8'),
    Buffer.from('|'),
    Buffer.from(payload.ciphertextBase64, 'utf8'),
  ]);
  return {
    ciphertextBase64: packed.toString('base64'),
    contentAuthTagBase64: payload.authTagBase64,
  };
}

export function unpackCiphertext(
  ciphertextBase64: string,
  contentAuthTagBase64: string,
): AesGcmCiphertext | null {
  try {
    const packed = Buffer.from(ciphertextBase64, 'base64').toString('utf8');
    const sep = packed.indexOf('|');
    if (sep < 0) {
      return null;
    }
    return {
      ivBase64: packed.slice(0, sep),
      ciphertextBase64: packed.slice(sep + 1),
      authTagBase64: contentAuthTagBase64,
    };
  } catch {
    return null;
  }
}

export function integrityHash(dataBase64: string): string {
  return createHmac('sha256', Buffer.from('sunrey.nexus.inbox.attachment-integrity.v1'))
    .update(dataBase64)
    .digest('hex');
}

export function constantTimeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) {
    return false;
  }
  return timingSafeEqual(ba, bb);
}