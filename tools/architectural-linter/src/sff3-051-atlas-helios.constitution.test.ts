import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-051 ATLAS-Helios institutional intelligence constitution', () => {
  it('extends canonical Helios and ATLAS owners without competing intelligence packages', () => {
    const declarationPath = join(
      REPO_ROOT,
      'docs/architecture/chunks/sff3-051-atlas-helios-institutional-intelligence.json',
    );
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-051');
    assert.ok(declaration.requires.includes('helios-atlas-institutional-financial-intelligence'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'helios-atlas-institutional-financial-intelligence');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/platform/src/helios/institutional-intelligence');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/helios-institutional-intelligence')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/atlas-helios')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/platform/src/helios/institutional-intelligence/index.ts')),
      true,
    );
    assert.equal(
      existsSync(join(REPO_ROOT, 'tests/sff3-051-atlas-helios-institutional-intelligence.test.ts')),
      true,
    );
  });
});