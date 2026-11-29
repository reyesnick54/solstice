import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-056 cryptographic assurance constitution', () => {
  it('extends canonical security without competing crypto packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-056-cryptographic-assurance.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-056');
    assert.ok(declaration.requires.includes('sunrey-sff3-cryptographic-assurance'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-sff3-cryptographic-assurance');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(
      capability.owner,
      'packages/sovereign-financial-fabric/src/cryptographic-assurance',
    );

    assert.equal(existsSync(join(REPO_ROOT, 'packages/post-quantum')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/crypto-v2')), false);
    assert.equal(
      existsSync(
        join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/cryptographic-assurance/index.ts'),
      ),
      true,
    );
    assert.equal(
      existsSync(join(REPO_ROOT, 'docs/architecture/sff-3.0/SFF3-056_CRYPTOGRAPHIC_ASSURANCE_REPORT.md')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'packages/security/src/assurance-key-lifecycle.ts')), true);
  });
});