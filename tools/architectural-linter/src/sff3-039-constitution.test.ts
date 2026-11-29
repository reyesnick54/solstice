import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-039 NEXUS Economic Message Protocol constitution', () => {
  it('implements one EMP owner under sovereign-financial-fabric', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-039-nexus-economic-message-protocol.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
    };
    assert.equal(declaration.chunk, 'SFF3-039');
    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus')), false);

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-economic-message-protocol');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(
      capability.owner,
      'packages/sovereign-financial-fabric/src/nexus/economic-message-protocol',
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-039-nexus-economic-message-protocol.md')), true);
  });
});