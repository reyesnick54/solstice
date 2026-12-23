/**
 * Operator-sealed privacy-plane durable state (track records, ψ_e map before erasure, DP seeds).
 * Wrapped with ML-KEM-768+X25519 hybrid envelopes (packages/security).
 */

import {
  generateHybridKemKeyPair,
  openEnvelopeHybridKem,
  sealEnvelopeHybridKem,
  type HybridKemEncryptedEnvelope,
} from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';

export type SealedPrivacyBlobV1 = Readonly<{
  readonly schemaVersion: 'cip.privacy.sealed_blob.v1';
  readonly blobId: string;
  readonly purpose: 'TRACK_RECORD_STORE' | 'PSI_E_MAPPING' | 'DP_SEED';
  readonly envelope: HybridKemEncryptedEnvelope;
  readonly blobDigest: string;
}>;

export function sealPrivacyBlob(input: {
  readonly blobId: string;
  readonly purpose: SealedPrivacyBlobV1['purpose'];
  readonly plaintext: unknown;
  readonly recipientPublicKey: Uint8Array;
  readonly keyId: string;
  readonly keyVersion: number;
}): SealedPrivacyBlobV1 {
  const canonical = Buffer.from(JSON.stringify(input.plaintext), 'utf8');
  const sealed = sealEnvelopeHybridKem({
    keyId: input.keyId,
    keyVersion: input.keyVersion,
    purpose: 'DATA_ENCRYPTION',
    recipientPublicKey: input.recipientPublicKey,
    plaintext: canonical,
  });
  if (!sealed.ok) {
    throw new Error(sealed.error.message);
  }
  const partial = {
    schemaVersion: 'cip.privacy.sealed_blob.v1' as const,
    blobId: input.blobId,
    purpose: input.purpose,
    envelope: sealed.value,
  };
  return Object.freeze({
    ...partial,
    blobDigest: civicRecordDigest('sunrey/civic/privacy_sealed_blob/v1', partial),
  });
}

export function openPrivacyBlob<T>(
  recipientSecretKey: Uint8Array,
  blob: SealedPrivacyBlobV1,
): T {
  const opened = openEnvelopeHybridKem(recipientSecretKey, blob.envelope);
  if (!opened.ok) {
    throw new Error(opened.error.message);
  }
  const text = opened.value.toString('utf8');
  return JSON.parse(text) as T;
}

export { generateHybridKemKeyPair };