import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-055 formal assurance constitution', () => {
  it('extends sovereign-financial-fabric without parallel formal packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-055-formal-assurance.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-055');
    assert.ok(declaration.requires.includes('sunrey-sff3-formal-assurance'));
    assert.ok(declaration.requires.includes('sunrey-formal-assurance'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-sff3-formal-assurance');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/formal-assurance');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/sff3-formal-assurance')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/formal-assurance')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/formal/registry/sff3-invariant-registry.json')),
      true,
    );
    assert.equal(
      existsSync(join(REPO_ROOT, 'docs/architecture/sff-3.0/SFF3-055_FORMAL_ASSURANCE_REPORT.md')),
      true,
    );
  });
});