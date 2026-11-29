import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-043 NEXUS Verified Economic Receipt constitution', () => {
  it('extends canonical NEXUS without parallel receipt authority packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-043-nexus-verified-economic-receipt.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-043');
    assert.ok(declaration.requires.includes('sunrey-nexus-verified-economic-receipt'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-verified-economic-receipt');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/nexus/verified-economic-receipt');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-receipt')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/verified-economic-receipt')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/verified-economic-receipt/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-043-nexus-verified-economic-receipt.md')), true);
  });
});