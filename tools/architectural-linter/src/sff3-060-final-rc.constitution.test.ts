import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-060 SFF 3.0 final release candidate constitution', () => {
  it('extends sovereign-financial-fabric without competing final-release packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-060-sff3-final-release-candidate.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-060');
    assert.ok(declaration.requires.includes('sunrey-sff3-final-release-candidate'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-sff3-final-release-candidate');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/sff3-final-release-candidate');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/sff3-final')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/financial-fabric-v3')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/sff3-final-release-candidate/index.ts')),
      true,
    );
    assert.equal(
      existsSync(join(REPO_ROOT, 'docs/architecture/sff-3.0/SFF3_060_MASTER_TECHNICAL_ARCHITECTURE_REPORT.md')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/operations/sff3-060-sandbox-deployment.md')), true);
  });
});