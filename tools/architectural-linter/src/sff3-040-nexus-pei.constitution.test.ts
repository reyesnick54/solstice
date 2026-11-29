import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-040 NEXUS Proof of Economic Intent constitution', () => {
  it('extends canonical NEXUS without parallel financial authority packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-040-nexus-proof-of-economic-intent.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-040');
    assert.ok(declaration.requires.includes('sunrey-nexus-proof-of-economic-intent'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-proof-of-economic-intent');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/proof-of-economic-intent')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-proof')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-040-nexus-proof-of-economic-intent.md')), true);
  });
});