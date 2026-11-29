import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-032 PRISM international payments constitution', () => {
  it('extends payments PRISM without competing international packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-032-prism-international-payments.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-032');
    assert.ok(declaration.requires.includes('sunrey-prism-international-payments'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-international-payments');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism-international-payments');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/international-payments')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/payments/src/prism-international-payments/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/payments/sff3-032-prism-international-payments.md')), true);
  });
});