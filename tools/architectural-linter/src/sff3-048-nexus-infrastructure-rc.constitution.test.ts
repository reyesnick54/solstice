import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-048 NEXUS infrastructure release candidate constitution', () => {
  it('extends NEXUS without competing network packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-048-nexus-infrastructure-release-candidate.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-048');
    assert.ok(declaration.requires.includes('sunrey-nexus-infrastructure-release-candidate'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-infrastructure-release-candidate');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(
      capability.owner,
      'packages/sovereign-financial-fabric/src/nexus/infrastructure-release-candidate',
    );

    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-sdk')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/relay-network')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/infrastructure-release-candidate/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/NEXUS_PROTOCOL_SPECIFICATION.md')), true);
  });
});