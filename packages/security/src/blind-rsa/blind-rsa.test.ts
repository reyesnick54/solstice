import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  blindRsaBlind,
  blindRsaBlindSign,
  blindRsaFinalize,
  blindRsaPrepare,
  blindRsaPreparedPayload,
  blindRsaVerify,
  generateBlindRsaKeyPair,
  importBlindRsaPublicKey,
} from './blind-rsa.ts';

describe('RFC 9474 blind RSA wrapper (@cloudflare/blindrsa-ts 0.4.6)', () => {
  it('round trips, verifies from the exported SPKI, and keeps the payload after the 32-byte prefix', async () => {
    const keys = await generateBlindRsaKeyPair();
    const message = new TextEncoder().encode('sunrey participation token');
    const prepared = blindRsaPrepare(message);
    assert.deepEqual(Buffer.from(blindRsaPreparedPayload(prepared)), Buffer.from(message));
    const { blindedMsg, inv } = await blindRsaBlind(keys.publicKey, prepared);
    assert.notDeepEqual(Buffer.from(blindedMsg), Buffer.from(prepared));
    const blindSig = await blindRsaBlindSign(keys.privateKey, blindedMsg);
    const signature = await blindRsaFinalize(keys.publicKey, prepared, blindSig, inv);
    const imported = await importBlindRsaPublicKey(keys.publicKeySpkiHex);
    assert.equal(await blindRsaVerify(imported, signature, prepared), true);
    const tampered = Uint8Array.from(prepared);
    tampered[tampered.length - 1] = (tampered[tampered.length - 1] ?? 0) ^ 1;
    assert.equal(await blindRsaVerify(imported, signature, tampered), false);
    const other = await generateBlindRsaKeyPair();
    assert.equal(await blindRsaVerify(other.publicKey, signature, prepared), false);
  });

  it('verifies when inputs arrive as pooled Node Buffers decoded from hex', async () => {
    const keys = await generateBlindRsaKeyPair();
    const prepared = blindRsaPrepare(new TextEncoder().encode('pooled'));
    const { blindedMsg, inv } = await blindRsaBlind(keys.publicKey, prepared);
    const sig = await blindRsaFinalize(keys.publicKey, prepared, await blindRsaBlindSign(keys.privateKey, blindedMsg), inv);
    const pk = await importBlindRsaPublicKey(keys.publicKeySpkiHex);
    const fromHex = (b: Uint8Array) => Buffer.from(Buffer.from(b).toString('hex'), 'hex');
    assert.equal(await blindRsaVerify(pk, fromHex(sig), fromHex(prepared)), true);
  });

  it('refuses keys below 2048 bits', async () => {
    await assert.rejects(() => generateBlindRsaKeyPair(1024));
  });
});
