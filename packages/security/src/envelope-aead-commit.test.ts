import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AES_GCM_KEY_BYTES } from './algorithms.ts';
import {
  aesGcmDecryptWithAadCommit,
  aesGcmEncryptWithAadCommit,
} from './envelope-aead-commit.ts';
import { unwrapSecurity } from './errors.ts';

describe('AES-GCM + HMAC key commitment', () => {
  it('round-trips with AAD and rejects tampering', () => {
    const key = Buffer.alloc(AES_GCM_KEY_BYTES, 0x42);
    const plaintext = Buffer.from('fixture-testimony-payload', 'utf8');
    const aad = Buffer.from('partner=civic-fixture|month=2020-01', 'utf8');
    const sealed = unwrapSecurity(aesGcmEncryptWithAadCommit({ key, plaintext, associatedData: aad }));
    const opened = unwrapSecurity(aesGcmDecryptWithAadCommit({ key, sealed }));
    assert.deepEqual(opened, plaintext);
    const bad = { ...sealed, ciphertextB64: Buffer.from('x').toString('base64') };
    const fail = aesGcmDecryptWithAadCommit({ key, sealed: bad });
    assert.equal(fail.ok, false);
  });
});