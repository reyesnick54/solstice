import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-030 PRISM treasury liquidity stress constitution', () => {
  it('extends PRISM without competing treasury-risk packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-030-prism-treasury-liquidity-stress.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-030');
    assert.ok(declaration.requires.includes('sunrey-prism-treasury-liquidity-stress'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-treasury-liquidity-stress');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism/treasury-exposure');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/prism-treasury-risk')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/payments/src/prism/treasury-exposure/index.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/payments/sff3-030-prism-treasury-liquidity-stress.md')), true);
  });
});