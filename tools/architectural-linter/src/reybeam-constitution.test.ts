import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { lintReyBeamBoundary } from './reybeam-guards.ts';
import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('ReyBeam Wave 0 constitution', () => {
  it('registers packages/reybeam as the single canonical owner', () => {
    const manifest = loadManifest(REPO_ROOT);
    const owners = manifest.packages.filter((pkg) => pkg.id === 'packages/reybeam');
    assert.equal(owners.length, 1);
    const pkg = owners[0]!;
    assert.equal(pkg.npmName, '@solstice/reybeam');
    assert.equal(pkg.path, 'packages/reybeam');
    assert.equal(pkg.financialStateMutation, false);
    assert.equal(pkg.executionAuthorityRequired, false);

    const componentOwners = manifest.components.filter((row) => row.id === 'reybeam');
    assert.equal(componentOwners.length, 1);
    assert.equal(componentOwners[0]!.canonicalOwner, 'packages/reybeam');

    assert.equal(evaluateCapability(manifest, 'sunrey-reybeam').owner, 'packages/reybeam');
    assert.equal(evaluateCapability(manifest, 'sunrey-reybeam').protected, true);

    assert.equal(existsSync(join(REPO_ROOT, 'packages/reybeam/src/index.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/rey-beam')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/reybeam-v2')), false);
  });

  it('has no forbidden imports under packages/reybeam/src', () => {
    const findings = lintReyBeamBoundary(REPO_ROOT).filter((row) => row.file.startsWith('packages/reybeam/'));
    assert.deepEqual(findings, []);
  });
});