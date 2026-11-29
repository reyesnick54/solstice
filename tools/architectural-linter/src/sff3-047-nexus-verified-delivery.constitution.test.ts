import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-047 NEXUS Verified Delivery constitution', () => {
  it('extends canonical NEXUS without parallel settlement or delivery authority packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-047-nexus-verified-delivery.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-047');
    assert.ok(declaration.requires.includes('sunrey-nexus-verified-delivery'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-verified-delivery');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/nexus/verified-delivery');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-verified-delivery')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/verified-delivery-orchestration')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/verified-delivery/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-047-nexus-verified-delivery.md')), true);
  });
});