import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateDeclaredChunks } from './constitution.ts';
import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-017 ATLAS programmable deposit gateway', () => {
  it('extends ATLAS without a parallel deposit package', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-017-atlas-programmable-deposit.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-017');
    assert.ok(declaration.requires.includes('sunrey-atlas-institutional-gateway'));
    assert.ok(declaration.requires.includes('sunrey-atlas-programmable-deposit-gateway'));

    const manifest = loadManifest(REPO_ROOT);
    assert.equal(evaluateCapability(manifest, 'sunrey-atlas-programmable-deposit-gateway').status, 'IMPLEMENTED');
    assert.equal(evaluateCapability(manifest, 'sunrey-atlas-programmable-deposit-gateway').owner, 'packages/sunrey-chain');

    const declared = evaluateDeclaredChunks(REPO_ROOT, manifest).find((evaluation) => evaluation.chunk === 'SFF3-017');
    assert.ok(declared);
    assert.equal(declared.mustStop, false);
    assert.deepEqual(declared.missing, []);

    assert.equal(existsSync(join(REPO_ROOT, 'docs/operations/sff3-017-atlas-programmable-deposit-gateway.md')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/sunrey-chain/src/atlas/programmable-deposits/gateway.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/sunrey-chain/src/atlas/programmable-deposits/types.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/programmable-deposit')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/deposit-token')), false);
  });
});