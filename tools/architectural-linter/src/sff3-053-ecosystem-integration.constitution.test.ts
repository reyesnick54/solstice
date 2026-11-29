import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-053 sovereign economic ecosystem integration constitution', () => {
  it('extends sovereign-financial-fabric without parallel ecosystem packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-053-sovereign-economic-ecosystem-integration.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-053');
    assert.ok(declaration.requires.includes('sunrey-sff3-sovereign-economic-ecosystem-integration'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-sff3-sovereign-economic-ecosystem-integration');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/ecosystem-integration');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/sovereign-ecosystem')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/ecosystem-integration')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/ecosystem-integration/index.ts')),
      true,
    );
    assert.equal(
      existsSync(join(REPO_ROOT, 'docs/sovereign-financial-fabric/sff3-053-sovereign-economic-ecosystem-integration.md')),
      true,
    );
  });
});