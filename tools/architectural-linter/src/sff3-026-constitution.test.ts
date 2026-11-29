import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-026 PRISM executable quotations constitution', () => {
  it('implements one protocol owner without competing packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-026-prism-executable-quotations.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-026');
    assert.ok(declaration.requires.includes('sunrey-prism-executable-quotations'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-executable-quotations');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism-executable-quotes');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/prism-executable-quotes')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/liquidity-reservation')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/payments/src/prism-executable-quotes/index.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/payments/sff3-026-prism-executable-quotations.md')), true);
  });
});