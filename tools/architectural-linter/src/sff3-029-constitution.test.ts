import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-029 PRISM native liquidity constitution', () => {
  it('implements one exchange liquidity owner without competing packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-029-prism-native-liquidity.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-029');
    assert.ok(declaration.requires.includes('sunrey-prism-native-liquidity'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-native-liquidity');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sunrey-exchange/src/prism-native-liquidity');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/liquidity-engine')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/market-making')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/sunrey-exchange/src/prism-native-liquidity/index.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/exchange/sff3-029-prism-native-liquidity.md')), true);
  });
});