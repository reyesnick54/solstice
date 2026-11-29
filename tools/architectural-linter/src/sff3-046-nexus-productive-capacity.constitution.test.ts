import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-046 NEXUS productive capacity protocol constitution', () => {
  it('extends canonical NEXUS without parallel capacity reservation packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-046-nexus-productive-capacity-protocol.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-046');
    assert.ok(declaration.requires.includes('sunrey-nexus-productive-capacity-protocol'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-productive-capacity-protocol');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/nexus/productive-capacity');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/productive-capacity-discovery')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-capacity-reservation')), false);
    assert.equal(
      existsSync(
        join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/productive-capacity/index.ts'),
      ),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-046-nexus-productive-capacity-protocol.md')), true);
  });
});