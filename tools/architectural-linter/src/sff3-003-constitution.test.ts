import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-003 closed native-asset economic constitution', () => {
  it('owns one closed-native policy plane without a competing constitution package', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-003-closed-native-economy.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-003');
    assert.ok(declaration.requires.includes('sunrey-closed-native-economy'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-closed-native-economy');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sunrey-chain/src/closed-native-economy');

    assert.equal(existsSync(join(REPO_ROOT, 'docs/economics/sff3-003-closed-native-asset-economic-constitution.md')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/economic-constitution')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/sunrey-chain/src/closed-native-economy/admission.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/payments/src/prism/boundary.ts')), true);
  });
});