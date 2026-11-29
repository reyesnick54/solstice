import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-057 adversarial security qualification constitution', () => {
  it('extends sovereign financial fabric without parallel security qualification owners', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-057-adversarial-security-qualification.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-057');
    assert.ok(declaration.requires.includes('sunrey-sff3-adversarial-security-qualification'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-sff3-adversarial-security-qualification');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(
      capability.owner,
      'packages/sovereign-financial-fabric/src/adversarial-security-qualification',
    );

    assert.equal(existsSync(join(REPO_ROOT, 'packages/sff3-security-qualification')), false);
    assert.equal(
      existsSync(
        join(
          REPO_ROOT,
          'packages/sovereign-financial-fabric/src/adversarial-security-qualification/index.ts',
        ),
      ),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/security/sff3-057-adversarial-security-qualification.md')), true);
  });
});