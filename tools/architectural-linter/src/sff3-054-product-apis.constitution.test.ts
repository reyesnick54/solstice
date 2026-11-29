import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-054 product APIs constitution', () => {
  it('extends services/api and sovereign-financial-fabric without competing product API packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-054-product-apis.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-054');
    assert.ok(declaration.requires.includes('sunrey-sff3-product-apis'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-sff3-product-apis');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/product-apis');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/product-apis')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'services/api/src/sff3-product-routes.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/architecture/sff-3.0/SFF3-054_PRODUCT_API_READINESS_REPORT.md')), true);
  });
});