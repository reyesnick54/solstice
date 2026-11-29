import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-025 PRISM native asset fiat off-ramp constitution', () => {
  it('extends payments PRISM without competing off-ramp packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-025-prism-native-asset-fiat-off-ramp.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-025');
    assert.ok(declaration.requires.includes('sunrey-prism-native-asset-fiat-off-ramp'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-native-asset-fiat-off-ramp');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism-native-off-ramp');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/off-ramp')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/fiat-off-ramp')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/payments/src/prism-native-off-ramp/index.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/payments/sff3-025-prism-native-asset-fiat-off-ramp.md')), true);
  });
});