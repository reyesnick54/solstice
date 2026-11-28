import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-020 PRISM universal financial rail constitution', () => {
  it('implements one adapter owner without competing packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-020-prism-universal-financial-rail.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-020');
    assert.ok(declaration.requires.includes('sunrey-prism-universal-financial-rail'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-universal-financial-rail');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism/universal-rail');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/prism')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/payments/src/prism/universal-rail/index.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/payments/sff3-020-prism-universal-financial-rail.md')), true);
  });
});