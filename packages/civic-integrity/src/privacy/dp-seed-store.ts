/**
 * Sealed DP draw seeds (Wave 7). Plaintext seeds never persist; operator unwraps at release time.
 * P7.9 upgrades wrapping to ML-KEM-768+X25519 hybrid; P7.8 uses AES envelope from KeyProvider material.
 */

import { sealEnvelope, openEnvelope, type EncryptedEnvelope } from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';

export type DpSealedSeedRecordV1 = Readonly<{
  readonly schemaVersion: 'cip.privacy.dp_seed_sealed.v1';
  readonly seedId: string;
  readonly scopeDatasetId: string;
  readonly envelope: EncryptedEnvelope;
  readonly recordDigest: string;
}>;

export function sealDpSeed(input: {
  readonly seedId: string;
  readonly scopeDatasetId: string;
  readonly seedBytes: Buffer;
  readonly masterKey: Buffer;
  readonly keyId: string;
  readonly keyVersion: number;
}): DpSealedSeedRecordV1 {
  if (input.seedBytes.length !== 32) {
    throw new TypeError('DP seed must be 32 bytes');
  }
  const sealed = sealEnvelope({
    keyId: input.keyId,
    keyVersion: input.keyVersion,
    purpose: 'DATA_ENCRYPTION',
    masterKey: input.masterKey,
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

export function openDpSeed(masterKey: Buffer, record: DpSealedSeedRecordV1): Buffer {
  const opened = openEnvelope(masterKey, record.envelope);
  if (!opened.ok) {
    throw new Error(opened.error.message);
  }
  if (opened.value.length !== 32) {
    throw new Error('DP seed length mismatch after unwrap');
  }
  return opened.value;
}