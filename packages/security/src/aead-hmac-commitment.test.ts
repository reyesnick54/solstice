import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { openAeadHmacCommitment, sealAeadHmacCommitment } from './aead-hmac-commitment.ts';

describe('AEAD-HMAC commitment', () => {
  it('round-trips plaintext and rejects tampered commitment', () => {
    const masterKey = Buffer.alloc(32, 0x42);
    const plaintext = Buffer.from('classified-testimony-blob', 'utf8');
    const aad = Buffer.from('cip.testimony.aad.v1|partner:civic-partner.fixture', 'utf8');
    const sealed = sealAeadHmacCommitment({ masterKey, plaintext, associatedData: aad });
    assert.ok(sealed.ok);
    const opened = openAeadHmacCommitment({ masterKey, record: sealed.value, associatedData: aad });
    assert.ok(opened.ok);
    assert.deepEqual(opened.value, plaintext);
    const tampered = {
      ...sealed.value,
      keyCommitmentHex: `${sealed.value.keyCommitmentHex.slice(0, -2)}00`,
    };
    const bad = openAeadHmacCommitment({ masterKey, record: tampered, associatedData: aad });
    assert.equal(bad.ok, false);
  });
});