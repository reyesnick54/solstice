import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-052 NEXUS-Helios autonomous commerce constitution', () => {
  it('extends canonical Helios and NEXUS without parallel commerce packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-052-nexus-helios-autonomous-commerce.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-052');
    assert.ok(declaration.requires.includes('sunrey-helios-nexus-autonomous-commerce'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-helios-nexus-autonomous-commerce');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/platform/src/helios/nexus-autonomous-commerce');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/helios-nexus')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/autonomous-commerce')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-agent-commerce')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/platform/src/helios/nexus-autonomous-commerce/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-052-nexus-helios-autonomous-commerce.md')), true);
    assert.equal(
      existsSync(
        join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/helios-autonomous-commerce-integration/index.ts'),
      ),
      true,
    );
  });
});