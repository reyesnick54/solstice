import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-024 PRISM native asset fiat on-ramp constitution', () => {
  it('implements one on-ramp owner without competing packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-024-prism-native-asset-fiat-on-ramp.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-024');
    assert.ok(declaration.requires.includes('sunrey-prism-native-asset-fiat-onramp'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-native-asset-fiat-onramp');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism-native-asset-onramp');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/onramp')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/payments/src/prism-native-asset-onramp/index.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/payments/sff3-024-prism-native-asset-fiat-on-ramp.md')), true);
  });
});