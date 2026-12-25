import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  gf256Add,
  gf256Mul,
  openAeadHmacCommitment,
  rfc9162VerifyInclusion,
  rfc9162InclusionProof,
  rfc9162LeafDigestHex,
  rfc9162MerkleRoot,
  sealAeadHmacCommitment,
  shamirCombineGf256,
  shamirProactiveRenewGf256,
  shamirSplitGf256,
} from '@solstice/security';

import { gateTestimonyVaultSimulationPath, TESTIMONY_PROHIBITED_FIELDS, TESTIMONY_VAULT_ENABLED } from '../src/testimony/index.ts';
import { createDeterministicRandomBytesPort } from '../src/testimony/fixtures/deterministic-random-bytes.ts';

describe('Wave 10 testimony foundation', () => {
  it('keeps the testimony vault disabled and gates simulation-only paths', () => {
    assert.equal(TESTIMONY_VAULT_ENABLED, false);
    const gate = gateTestimonyVaultSimulationPath();
    assert.equal(gate.allowed, true);
  });

  it('denylist blocks person-identifying public fields', () => {
    assert.ok(TESTIMONY_PROHIBITED_FIELDS.includes('victimName'));
    assert.ok(TESTIMONY_PROHIBITED_FIELDS.includes('email'));
  });

  it('wires security Shamir, renewal, AEAD-HMAC, and RFC 9162 Merkle primitives', () => {
    assert.equal(gf256Add(0x57, 0x83), 0xd4);
    assert.equal(gf256Mul(0x02, 0x87), 0x15);
    const rng = createDeterministicRandomBytesPort(Uint8Array.from({ length: 32 }, (_, i) => i + 1));
    let counter = 0;
    const secret = Uint8Array.from({ length: 16 }, (_, i) => (i + 3) & 0xff);
    const split = shamirSplitGf256({
      threshold: 3,
      shareCount: 5,
      secret,
      randomCoefficient: (n) => rng.randomBytes(n),
    });
    assert.ok(split.ok);
    const renewed = shamirProactiveRenewGf256({
      threshold: 3,
      shares: split.value,
      randomCoefficient: (n) => {
        counter += 1;
        return Uint8Array.from({ length: n }, () => counter & 0xff);
      },
    });
    assert.ok(renewed.ok);
    const opened = shamirCombineGf256(3, renewed.value.slice(0, 3));
    assert.ok(opened.ok);
    assert.deepEqual(opened.value, secret);

    const masterKey = Buffer.alloc(32, 0x11);
    const aad = Buffer.from('cip.testimony.foundation/v1', 'utf8');
    const sealed = sealAeadHmacCommitment({
      masterKey,
      plaintext: Buffer.from('sealed', 'utf8'),
      associatedData: aad,
    });
    assert.ok(sealed.ok);
    const pt = openAeadHmacCommitment({ masterKey, record: sealed.value, associatedData: aad });
    assert.ok(pt.ok);

    const leaves = [rfc9162LeafDigestHex(Buffer.from('leaf-a'))];
    const root = rfc9162MerkleRoot(leaves);
    const proof = rfc9162InclusionProof(leaves, 0);
    assert.ok(proof);
    assert.equal(rfc9162VerifyInclusion({ rootHex: root, leafHex: leaves[0]!, proof }), true);
  });
});