import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateDeclaredChunks } from './constitution.ts';
import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-018 ATLAS institutional release candidate', () => {
  it('extends canonical ATLAS owners without a parallel product package', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-018-atlas-release-candidate.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-018');
    assert.ok(declaration.requires.includes('sunrey-atlas-institutional-gateway'));
    assert.ok(declaration.requires.includes('sunrey-atlas-institutional-release-candidate'));

    const manifest = loadManifest(REPO_ROOT);
    assert.equal(evaluateCapability(manifest, 'sunrey-atlas-institutional-release-candidate').status, 'IMPLEMENTED');
    assert.equal(evaluateCapability(manifest, 'sunrey-atlas-institutional-release-candidate').owner, 'packages/treasury');

    const evaluated = evaluateDeclaredChunks(REPO_ROOT, manifest).find((row) => row.chunk === 'SFF3-018');
    assert.ok(evaluated);
    assert.equal(evaluated.mustStop, false);
    assert.deepEqual(evaluated.missing, []);

    assert.equal(existsSync(join(REPO_ROOT, 'packages/atlas')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/treasury/src/atlas/release-candidate/orchestrator.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'api/sunrey-atlas-institutional-v1.openapi.yaml')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/operations/sff3-018-atlas-institutional-integration-guide.md')), true);
  });
});