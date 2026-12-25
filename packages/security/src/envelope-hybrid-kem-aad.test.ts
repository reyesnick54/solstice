import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { generateHybridKemKeyPair } from './envelope-hybrid-kem.ts';
import { openHybridKemRecipientEnvelope, sealToHybridKemRecipient } from './envelope-hybrid-kem-aad.ts';

describe('hybrid KEM envelope with AAD', () => {
  it('opens only when associated data matches', () => {
    const kem = generateHybridKemKeyPair();
    const aad = Buffer.from('testimony share binding', 'utf8');
    const sealed = sealToHybridKemRecipient({
      keyId: 'cust_sim',
      keyVersion: 1,
      purpose: 'DATA_ENCRYPTION',
      recipientPublicKey: kem.publicKey,
      plaintext: Buffer.from('share-bytes'),
      associatedData: aad,
    });
    assert.equal(sealed.ok, true);
    if (!sealed.ok) return;
    const opened = openHybridKemRecipientEnvelope(kem.secretKey, sealed.value);
    assert.equal(opened.ok, true);
    if (!opened.ok) return;
    assert.equal(opened.value.toString('utf8'), 'share-bytes');
    const tampered = { ...sealed.value, associatedDataBase64: Buffer.from('x', 'utf8').toString('base64') };
    const bad = openHybridKemRecipientEnvelope(kem.secretKey, tampered);
    assert.equal(bad.ok, false);
  });
});