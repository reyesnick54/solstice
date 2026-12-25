/**
 * ML-KEM-768 + X25519 hybrid envelope with AES-256-GCM associated data binding (Wave 10).
 */

import { ml_kem768_x25519 } from '@noble/post-quantum/hybrid.js';

import {
  AES_256_GCM,
  ENVELOPE_SCHEMA_VERSION_HYBRID_KEM_AAD,
  HYBRID_KEM_ML_KEM768_X25519,
} from './algorithms.ts';
import { aesGcmDecryptWithAssociatedData, aesGcmEncryptWithAssociatedData } from './aes-gcm-aad.ts';
import {
  generateDek,
  unwrapDek,
  wrapDek,
  type EncryptedEnvelope,
} from './envelope.ts';
import { securityErr, securityOk, type SecurityResult } from './errors.ts';
import type { KeyPurpose } from './purposes.ts';

export type HybridKemAadEncryptedEnvelope = Omit<
  EncryptedEnvelope,
  'schemaVersion' | 'wrappingAlgorithm'
> &
  Readonly<{
    readonly schemaVersion: typeof ENVELOPE_SCHEMA_VERSION_HYBRID_KEM_AAD;
    readonly wrappingAlgorithm: typeof HYBRID_KEM_ML_KEM768_X25519;
    readonly kemCiphertextBase64: string;
    readonly recipientPublicKeyBase64: string;
    readonly associatedDataBase64: string;
  }>;

export function sealToHybridKemRecipient(input: {
  readonly keyId: string;
  readonly keyVersion: number;
  readonly purpose: KeyPurpose;
  readonly recipientPublicKey: Uint8Array;
  readonly plaintext: Buffer;
  readonly associatedData: Buffer;
}): SecurityResult<HybridKemAadEncryptedEnvelope> {
  const encapsulated = ml_kem768_x25519.encapsulate(input.recipientPublicKey);
  const masterKey = Buffer.from(encapsulated.sharedSecret);
  const dek = generateDek();
  const wrapped = wrapDek(masterKey, dek);
  if (!wrapped.ok) {
    return wrapped;
  }
  const sealed = aesGcmEncryptWithAssociatedData(dek, input.plaintext, input.associatedData);
  if (!sealed.ok) {
    return sealed;
  }
  return securityOk(
    Object.freeze({
      schemaVersion: ENVELOPE_SCHEMA_VERSION_HYBRID_KEM_AAD,
      algorithm: AES_256_GCM,
      wrappingAlgorithm: HYBRID_KEM_ML_KEM768_X25519,
      keyId: input.keyId,
      keyVersion: input.keyVersion,
      purpose: input.purpose,
      iv: sealed.value.iv.toString('base64'),
      authTag: sealed.value.authTag.toString('base64'),
      wrappedDek: wrapped.value.wrappedDek,
      wrappedDekIv: wrapped.value.wrappedDekIv,
      wrappedDekAuthTag: wrapped.value.wrappedDekAuthTag,
      ciphertext: sealed.value.ciphertext.toString('base64'),
      kemCiphertextBase64: Buffer.from(encapsulated.cipherText).toString('base64'),
      recipientPublicKeyBase64: Buffer.from(input.recipientPublicKey).toString('base64'),
      associatedDataBase64: input.associatedData.toString('base64'),
    }),
  );
}

export function openHybridKemRecipientEnvelope(
  recipientSecretKey: Uint8Array,
  envelope: HybridKemAadEncryptedEnvelope,
): SecurityResult<Buffer> {
  if (envelope.schemaVersion !== ENVELOPE_SCHEMA_VERSION_HYBRID_KEM_AAD) {
    return securityErr('CIPHERTEXT_MALFORMED', 'unsupported hybrid AAD envelope schema version');
  }
  if (envelope.wrappingAlgorithm !== HYBRID_KEM_ML_KEM768_X25519) {
    return securityErr('UNSUPPORTED_ALGORITHM', 'envelope KEM is not ML-KEM-768+X25519');
  }
  const associatedData = Buffer.from(envelope.associatedDataBase64, 'base64');
  const kemCipher = Buffer.from(envelope.kemCiphertextBase64, 'base64');
  const shared = ml_kem768_x25519.decapsulate(kemCipher, recipientSecretKey);
  const masterKey = Buffer.from(shared);
  const dek = unwrapDek(
    masterKey,
    envelope.wrappedDek,
    envelope.wrappedDekIv,
    envelope.wrappedDekAuthTag,
  );
  if (!dek.ok) {
    return dek;
  }
  return aesGcmDecryptWithAssociatedData(
    dek.value,
    Buffer.from(envelope.iv, 'base64'),
    Buffer.from(envelope.authTag, 'base64'),
    Buffer.from(envelope.ciphertext, 'base64'),
    associatedData,
  );
}