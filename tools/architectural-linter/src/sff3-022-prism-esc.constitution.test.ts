import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-022 PRISM Economic Settlement Capsule constitution', () => {
  it('implements one ESC owner without competing settlement packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-022-prism-economic-settlement-capsule.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-022');
    assert.ok(declaration.requires.includes('sunrey-prism-economic-settlement-capsule'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-economic-settlement-capsule');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism-economic-settlement-capsule');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/settlement-capsule')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/payments/src/prism-economic-settlement-capsule/index.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/payments/sff3-022-prism-economic-settlement-capsule.md')), true);
  });
});