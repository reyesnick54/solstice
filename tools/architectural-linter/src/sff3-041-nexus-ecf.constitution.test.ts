import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-041 NEXUS Economic Communication Firewall constitution', () => {
  it('extends canonical NEXUS without parallel security or messaging authority packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-041-nexus-economic-communication-firewall.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-041');
    assert.ok(declaration.requires.includes('sunrey-nexus-economic-communication-firewall'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-economic-communication-firewall');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(
      capability.owner,
      'packages/sovereign-financial-fabric/src/nexus/economic-communication-firewall',
    );

    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-economic-communication-firewall')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-ecf')), false);
    assert.equal(
      existsSync(
        join(
          REPO_ROOT,
          'packages/sovereign-financial-fabric/src/nexus/economic-communication-firewall/index.ts',
        ),
      ),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-041-nexus-economic-communication-firewall.md')), true);
  });
});