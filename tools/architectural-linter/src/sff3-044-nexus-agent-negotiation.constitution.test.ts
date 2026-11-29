import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-044 NEXUS agent negotiation constitution', () => {
  it('extends canonical NEXUS without parallel negotiation packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-044-nexus-agent-negotiation.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-044');
    assert.ok(declaration.requires.includes('sunrey-nexus-agent-negotiation'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-agent-negotiation');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/nexus/agent-negotiation');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-agent-negotiation')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/agent-commerce')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/agent-negotiation/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-044-nexus-agent-negotiation.md')), true);
  });
});