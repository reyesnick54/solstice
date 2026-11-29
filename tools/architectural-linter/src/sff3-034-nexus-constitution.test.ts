import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-034 NEXUS sovereign economic identity constitution', () => {
  it('extends canonical identity without competing NEXUS identity packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-034-nexus-sovereign-economic-identity.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-034');
    assert.ok(declaration.requires.includes('sunrey-nexus-sovereign-economic-identity'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-sovereign-economic-identity');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/identity/src/nexus');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-identity')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/sei')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/identity/src/nexus/index.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/identity/sff3-034-nexus-sovereign-economic-identity.md')), true);
  });
});