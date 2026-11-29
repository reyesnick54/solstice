import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-050 NEXUS-PRISM economic messaging payment constitution', () => {
  it('extends canonical NEXUS without parallel payment gateway packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-050-nexus-prism-economic-messaging-payment.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-050');
    assert.ok(declaration.requires.includes('sunrey-nexus-prism-economic-messaging-payment'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-prism-economic-messaging-payment');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(
      capability.owner,
      'packages/sovereign-financial-fabric/src/nexus/economic-messaging-payment-integration',
    );

    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-prism-payment')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/economic-payment-gateway')), false);
    assert.equal(
      existsSync(
        join(
          REPO_ROOT,
          'packages/sovereign-financial-fabric/src/nexus/economic-messaging-payment-integration/index.ts',
        ),
      ),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-050-nexus-prism-economic-messaging-payment.md')), true);
  });
});