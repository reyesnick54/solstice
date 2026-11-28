import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateDeclaredChunks } from './constitution.ts';
import { evaluateCapability, loadManifest } from './manifest.ts';
import { lintSff3Boundary } from './sff3-guards.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-002 sovereign financial fabric constitution', () => {
  it('declares chunk requirements without protected gaps', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/chunk-sff3-002.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-002');

    const manifest = loadManifest(REPO_ROOT);
    for (const capability of [
      'sunrey-sovereign-financial-fabric',
      'sunrey-sff3-atlas',
      'sunrey-sff3-prism',
      'sunrey-sff3-nexus',
    ]) {
      assert.equal(evaluateCapability(manifest, capability).status, 'IMPLEMENTED');
    }

    const evaluated = evaluateDeclaredChunks(REPO_ROOT, manifest).find((row) => row.chunk === 'SFF3-002');
    assert.ok(evaluated);
    assert.equal(evaluated.mustStop, false);
    assert.deepEqual(evaluated.missing, []);
  });

  it('rejects competing SFF3 family packages and authority bypass', () => {
    assert.equal(existsSync(join(REPO_ROOT, 'packages/atlas')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/prism')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus')), false);
    assert.equal(lintSff3Boundary(REPO_ROOT).length, 0);
  });
});