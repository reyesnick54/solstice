import { createCipheriv, createDecipheriv, createHash, createHmac, createSign, createVerify, generateKeyPairSync, hkdfSync, randomBytes } from 'node:crypto';

import { SecretValue } from '@solstice/security';

import { MLS_LIBRARY_EVALUATION } from './mls-library-evaluation.ts';

export const NEXUS_CIPHER_SUITE_ID = MLS_LIBRARY_EVALUATION.simulationCipherSuite.id;

const GCM_IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const EPOCH_INFO = 'sunrey.nexus.mls.epoch.v1';
const MSG_INFO = 'sunrey.nexus.mls.app.v1';

export type NexusMessagingKeyPair = {
  readonly publicKeyPem: string;
  readonly privateKey: SecretValue;
};

export function generateMessagingKeyPair(): NexusMessagingKeyPair {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return {
    publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    privateKey: new SecretValue(privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()),
  };
}

export function signPayload(privateKey: SecretValue, payload: Uint8Array): string {
  const signer = createSign('SHA256');
  signer.update(payload);
  signer.end();
  return signer.sign(privateKey.revealUtf8(), 'base64');
}

export function verifyPayload(publicKeyPem: string, payload: Uint8Array, signatureBase64: string): boolean {
  const verifier = createVerify('SHA256');
  verifier.update(payload);
  verifier.end();
  return verifier.verify(publicKeyPem, signatureBase64, 'base64');
}

export function deriveEpochSecret(root: SecretValue, epoch: number, conversationId: string): SecretValue {
  const salt = createHash('sha256').update(conversationId).digest();
  const ikm = root.reveal();
  const out = hkdfSync('sha256', ikm, salt, `${EPOCH_INFO}:${epoch}`, 32);
  return new SecretValue(Buffer.from(out));
}

export function deriveMessageKey(epochSecret: SecretValue, messageId: string): SecretValue {
  const out = hkdfSync('sha256', epochSecret.reveal(), Buffer.alloc(0), `${MSG_INFO}:${messageId}`, 32);
  return new SecretValue(Buffer.from(out));
}

export function encryptAead(key: SecretValue, plaintext: Uint8Array, aad: Uint8Array): { ciphertext: string; iv: string } {
  const iv = randomBytes(GCM_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key.reveal(), iv, { authTagLength: GCM_TAG_BYTES });
  cipher.setAAD(Buffer.from(aad));
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    ciphertext: Buffer.concat([encrypted, tag]).toString('base64'),
  };
}

export function decryptAead(
  key: SecretValue,
  ciphertextBase64: string,
  ivBase64: string,
  aad: Uint8Array,
): SecurityDecryptResult {
  try {
    const buf = Buffer.from(ciphertextBase64, 'base64');
    if (buf.length < GCM_TAG_BYTES) {
      return { ok: false };
    }
    const encrypted = buf.subarray(0, buf.length - GCM_TAG_BYTES);
    const tag = buf.subarray(buf.length - GCM_TAG_BYTES);
    const decipher = createDecipheriv('aes-256-gcm', key.reveal(), Buffer.from(ivBase64, 'base64'), {
      authTagLength: GCM_TAG_BYTES,
    });
    decipher.setAAD(Buffer.from(aad));
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return { ok: true, plaintext };
  } catch {
    return { ok: false };
  }
}

export type SecurityDecryptResult =
  | { readonly ok: true; readonly plaintext: Buffer }
  | { readonly ok: false };

export function messageAuthenticationMac(epochSecret: SecretValue, wire: Uint8Array): string {
  return createHmac('sha256', epochSecret.reveal()).update(wire).digest('base64');
}

export function verifyMessageAuthenticationMac(epochSecret: SecretValue, wire: Uint8Array, mac: string): boolean {
  const expected = messageAuthenticationMac(epochSecret, wire);
  return timingSafeEqualBase64(expected, mac);
}

function timingSafeEqualBase64(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'base64');
  const bb = Buffer.from(b, 'base64');
  if (ba.length !== bb.length) {
    return false;
  }
  return createHmac('sha256', 'constant-time-compare').update(ba).digest().equals(
    createHmac('sha256', 'constant-time-compare').update(bb).digest(),
  );
}

export function stableWireBytes(parts: readonly string[]): Uint8Array {
  return new TextEncoder().encode(parts.join('\u{1f}'));
}