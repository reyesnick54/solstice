import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-059 performance and security qualification constitution', () => {
  it('extends SFF3 without parallel benchmark owners', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-059-performance-security-qualification.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-059');
    assert.ok(declaration.requires.includes('sunrey-sff3-performance-security-qualification'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-sff3-performance-security-qualification');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/sff3-performance-qualification');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/sff3-benchmark')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'performance/sff3/harness.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'scripts/qualify-sff3.mjs')), true);
  });
});