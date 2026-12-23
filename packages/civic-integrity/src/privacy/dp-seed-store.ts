/**
 * Sealed DP draw seeds. Plaintext seeds never persist; hybrid ML-KEM-768+X25519 wrap (P7.9).
 */

import {
  openEnvelopeHybridKem,
  sealEnvelopeHybridKem,
  type HybridKemEncryptedEnvelope,
} from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';

export type DpSealedSeedRecordV1 = Readonly<{
  readonly schemaVersion: 'cip.privacy.dp_seed_sealed.v1';
  readonly seedId: string;
  readonly scopeDatasetId: string;
  readonly envelope: HybridKemEncryptedEnvelope;
  readonly recordDigest: string;
}>;

export function sealDpSeed(input: {
  readonly seedId: string;
  readonly scopeDatasetId: string;
  readonly seedBytes: Buffer;
  readonly recipientPublicKey: Uint8Array;
  readonly keyId: string;
  readonly keyVersion: number;
}): DpSealedSeedRecordV1 {
  if (input.seedBytes.length !== 32) {
    throw new TypeError('DP seed must be 32 bytes');
  }
  const sealed = sealEnvelopeHybridKem({
    keyId: input.keyId,
    keyVersion: input.keyVersion,
    purpose: 'DATA_ENCRYPTION',
    recipientPublicKey: input.recipientPublicKey,
    plaintext: input.seedBytes,
  });
  if (!sealed.ok) {
    throw new Error(sealed.error.message);
  }
  const partial = {
    schemaVersion: 'cip.privacy.dp_seed_sealed.v1' as const,
    seedId: input.seedId,
    scopeDatasetId: input.scopeDatasetId,
    envelope: sealed.value,
  };
  return Object.freeze({
    ...partial,
    recordDigest: civicRecordDigest('sunrey/civic/dp_seed_sealed/v1', partial),
  });
}

export function openDpSeed(recipientSecretKey: Uint8Array, record: DpSealedSeedRecordV1): Buffer {
  const opened = openEnvelopeHybridKem(recipientSecretKey, record.envelope);
  if (!opened.ok) {
    throw new Error(opened.error.message);
  }
  if (opened.value.length !== 32) {
    throw new Error('DP seed length mismatch after unwrap');
  }
  return opened.value;
}