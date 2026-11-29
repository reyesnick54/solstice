import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-038 NEXUS message replication constitution', () => {
  it('extends sovereign-financial-fabric without competing NEXUS relay packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-038-nexus-message-replication.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-038');
    assert.ok(declaration.requires.includes('sunrey-nexus-message-replication'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-message-replication');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(
      capability.owner,
      'packages/sovereign-financial-fabric/src/nexus/message-replication',
    );

    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-relay')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/message-replication/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/operations/sff3-038-nexus-message-replication.md')), true);
  });
});