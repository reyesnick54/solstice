import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-033 PRISM infrastructure release candidate constitution', () => {
  it('extends PRISM without competing infrastructure packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-033-prism-infrastructure-release-candidate.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-033');
    assert.ok(declaration.requires.includes('sunrey-prism-infrastructure-release-candidate'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-infrastructure-release-candidate');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism-infrastructure-release-candidate');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/prism-infrastructure')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/prism-recovery')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/payments/src/prism-infrastructure-release-candidate/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/payments/sff3-033-prism-infrastructure-release-candidate.md')), true);
  });
});