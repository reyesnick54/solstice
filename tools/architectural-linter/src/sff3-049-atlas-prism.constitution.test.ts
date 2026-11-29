import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-049 ATLAS-PRISM institutional integration constitution', () => {
  it('extends canonical ATLAS and PRISM owners without competing integration packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-049-atlas-prism-institutional-release-candidate.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-049');
    assert.ok(declaration.requires.includes('sunrey-atlas-prism-institutional-release-candidate'));
    assert.ok(declaration.requires.includes('sunrey-atlas-institutional-release-candidate'));
    assert.ok(declaration.requires.includes('sunrey-prism-infrastructure-release-candidate'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-atlas-prism-institutional-release-candidate');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/atlas-prism-institutional-release-candidate');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/atlas-prism')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/institutional-settlement-engine')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/payments/src/atlas-prism-institutional-release-candidate/index.ts')),
      true,
    );
    assert.equal(
      existsSync(join(REPO_ROOT, 'docs/architecture/sff-3.0/SFF3-049_ATLAS_PRISM_INTEGRATION_REPORT.md')),
      true,
    );
  });
});