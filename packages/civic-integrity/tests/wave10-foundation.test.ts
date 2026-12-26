import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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

const REPO_ROOT = join(import.meta.dirname, '../../..');
const THREAT_MODEL = join(
  REPO_ROOT,
  'docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md',
);

describe('Wave 10 testimony foundation', () => {
  it('keeps the testimony vault disabled and gates simulation-only paths', () => {
    assert.equal(TESTIMONY_VAULT_ENABLED, false);
    const gate = gateTestimonyVaultSimulationPath();
    assert.equal(gate.allowed, true);
    const liveCapabilities = readFileSync(
      join(REPO_ROOT, 'packages/config/src/live-capabilities.ts'),
      'utf8',
    );
    const block = liveCapabilities.slice(
      liveCapabilities.indexOf("'skyrey-testimony-vault'"),
      liveCapabilities.indexOf("'skyrey-testimony-vault'") + 800,
    );
    assert.match(block, /status:\s*'LICENSE_REQUIRED'/);
    assert.match(block, /Threshold testimony vault/);
  });

  it('registers ADR-0058 and threat model T1–T10', () => {
    const registry = readFileSync(join(REPO_ROOT, 'packages/config/src/adr-governance.ts'), 'utf8');
    assert.match(registry, /number:\s*'0058'/);
    const md = readFileSync(THREAT_MODEL, 'utf8');
    for (let i = 1; i <= 10; i += 1) {
      assert.match(md, new RegExp(`\\*\\*T${i}\\*\\*`));
      const row = md.split('\n').find((line) => line.includes(`**T${i}**`) && line.includes('wave10-'));
      assert.ok(row, `threat model row for T${i} must anchor a wave10 test`);
      const pathMatch = row.match(/`(packages\/civic-integrity\/tests\/wave10-[^`]+\.test\.ts)`/);
      assert.ok(pathMatch, `T${i} must cite a wave10 test path in backticks`);
      assert.ok(existsSync(join(REPO_ROOT, pathMatch[1]!)), pathMatch[1]);
    }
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