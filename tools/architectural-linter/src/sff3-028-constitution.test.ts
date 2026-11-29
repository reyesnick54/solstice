import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-028 PRISM cross-rail settlement constitution', () => {
  it('implements one cross-rail owner without competing packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-028-prism-cross-rail-settlement.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-028');
    assert.ok(declaration.requires.includes('sunrey-prism-cross-rail-settlement'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-cross-rail-settlement');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism-cross-rail-settlement');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/cross-rail-settlement')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/payments/src/prism-cross-rail-settlement/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/payments/sff3-028-prism-cross-rail-settlement.md')), true);
  });
});