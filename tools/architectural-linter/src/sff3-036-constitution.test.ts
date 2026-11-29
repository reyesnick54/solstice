import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-036 NEXUS E2E encryption constitution', () => {
  it('extends NEXUS without competing messaging packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-036-nexus-e2e-encryption.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-036');
    assert.ok(declaration.requires.includes('sunrey-sff3-nexus-e2e-encryption'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-sff3-nexus-e2e-encryption');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/nexus/messaging');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/messaging/engine.ts')),
      true,
    );
    assert.equal(
      existsSync(join(REPO_ROOT, 'docs/architecture/nexus/SFF3-036_NEXUS_E2E_ENCRYPTION.md')),
      true,
    );
  });
});