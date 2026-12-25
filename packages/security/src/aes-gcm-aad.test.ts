import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  aesGcmDecryptWithAssociatedData,
  aesGcmEncryptWithAssociatedData,
} from './aes-gcm-aad.ts';

describe('aes-gcm-aad', () => {
  it('round-trips with associated data binding', () => {
    const key = Buffer.alloc(32, 0x42);
    const plaintext = Buffer.from('testimony ciphertext bytes', 'utf8');
    const aad = Buffer.from('context binding', 'utf8');
    const sealed = aesGcmEncryptWithAssociatedData(key, plaintext, aad);
    assert.equal(sealed.ok, true);
    if (!sealed.ok) return;
    const opened = aesGcmDecryptWithAssociatedData(
      key,
      sealed.value.iv,
      sealed.value.authTag,
      sealed.value.ciphertext,
      aad,
    );
    assert.equal(opened.ok, true);
    if (!opened.ok) return;
    assert.equal(opened.value.toString('utf8'), plaintext.toString('utf8'));
    const tampered = aesGcmDecryptWithAssociatedData(
      key,
      sealed.value.iv,
      sealed.value.authTag,
      sealed.value.ciphertext,
      Buffer.from('wrong aad', 'utf8'),
    );
    assert.equal(tampered.ok, false);
  });
});