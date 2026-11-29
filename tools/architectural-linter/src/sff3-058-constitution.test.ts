import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-058 resilience disaster recovery constitution', () => {
  it('extends sovereign-financial-fabric without parallel DR packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-058-resilience-disaster-recovery.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-058');
    assert.ok(declaration.requires.includes('sunrey-sff3-resilience-disaster-recovery'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-sff3-resilience-disaster-recovery');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/resilience');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/chaos-v2')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/disaster-recovery')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/resilience/index.ts')), true);
  });
});