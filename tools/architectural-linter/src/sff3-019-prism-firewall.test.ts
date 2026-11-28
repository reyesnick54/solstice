import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-019 PRISM sovereign asset firewall', () => {
  it('extends PRISM without competing firewall packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-019-prism-sovereign-asset-firewall.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-019');
    assert.ok(declaration.requires.includes('sunrey-sff3-prism-sovereign-asset-firewall'));
    assert.ok(declaration.requires.includes('sunrey-closed-native-economy'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-sff3-prism-sovereign-asset-firewall');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/prism')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/payments/src/prism/firewall.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/economics/sff3-019-prism-sovereign-asset-firewall.md')), true);
  });
});