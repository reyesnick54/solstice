import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-021 PRISM external stablecoin settlement constitution', () => {
  it('extends payments PRISM without competing settlement packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-021-prism-external-stablecoin-settlement.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-021');
    assert.ok(declaration.requires.includes('sunrey-prism-external-stablecoin-settlement'));
    assert.ok(declaration.requires.includes('sunrey-prism-universal-financial-rail'));
    assert.ok(declaration.requires.includes('sunrey-sff3-prism-sovereign-asset-firewall'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-external-stablecoin-settlement');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism-external-stablecoin-settlement');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/prism')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/payments/src/prism-external-stablecoin-settlement/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/payments/sff3-021-prism-external-stablecoin-settlement.md')), true);
  });
});