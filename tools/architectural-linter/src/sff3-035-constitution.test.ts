import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-035 NEXUS relay fabric constitution', () => {
  it('extends sovereign-financial-fabric without competing relay packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-035-nexus-relay-fabric.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-035');
    assert.ok(declaration.requires.includes('sunrey-nexus-relay-fabric'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-relay-fabric');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/nexus/relay-fabric');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/relayer')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/architecture/adr/ADR-0047-sff3-nexus-relay-fabric.md')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/SFF3-035-relay-fabric-deployment.md')), true);
  });
});