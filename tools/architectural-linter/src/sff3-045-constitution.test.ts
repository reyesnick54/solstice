import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-045 NEXUS Machine Economic Communications constitution', () => {
  it('implements one M2M owner under sovereign-financial-fabric', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-045-nexus-machine-economic-communications.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-045');
    assert.ok(declaration.requires.includes('sunrey-nexus-machine-economic-communications'));
    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus')), false);

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-machine-economic-communications');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(
      capability.owner,
      'packages/sovereign-financial-fabric/src/nexus/machine-economic-communications',
    );
    assert.equal(
      existsSync(
        join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/machine-economic-communications/index.ts'),
      ),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-045-nexus-machine-economic-communications.md')), true);
  });
});