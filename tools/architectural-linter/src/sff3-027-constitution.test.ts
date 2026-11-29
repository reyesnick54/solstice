import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-027 PRISM native custody and Exchange settlement', () => {
  it('extends canonical owners without parallel settlement packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-027-prism-native-custody-settlement.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-027');
    assert.ok(declaration.requires.includes('sunrey-prism-native-custody-settlement'));
    assert.ok(declaration.requires.includes('sunrey-exchange-native-settlement'));
    assert.ok(declaration.requires.includes('sunrey-institutional-custody'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-prism-native-custody-settlement');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/payments/src/prism-native-custody-settlement');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/prism-settlement')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/payments/src/prism-native-custody-settlement/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/payments/sff3-027-prism-native-custody-settlement.md')), true);
  });
});