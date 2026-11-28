import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateDeclaredChunks } from './constitution.ts';
import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('CHUNK-170 ATLAS institutional gateway', () => {
  it('extends provider runtime without a parallel integration package', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/chunk-170-atlas.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'CHUNK-170');
    assert.ok(declaration.requires.includes('sunrey-provider-runtime'));
    assert.ok(declaration.requires.includes('sunrey-atlas-institutional-gateway'));

    const manifest = loadManifest(REPO_ROOT);
    assert.equal(evaluateCapability(manifest, 'sunrey-atlas-institutional-gateway').status, 'IMPLEMENTED');
    assert.equal(evaluateCapability(manifest, 'sunrey-atlas-institutional-gateway').owner, 'packages/sunrey-chain');
    const declared = evaluateDeclaredChunks(REPO_ROOT, manifest).find((evaluation) => evaluation.chunk === 'CHUNK-170');
    assert.ok(declared);
    assert.equal(declared.mustStop, false);
    assert.deepEqual(declared.missing, []);

    assert.equal(existsSync(join(REPO_ROOT, 'docs/operations/sff3-005-atlas-institutional-gateway.md')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/sunrey-chain/src/atlas/types.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/sunrey-chain/src/atlas/gateway.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/sunrey-chain/src/atlas/simulator/adapter.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/atlas')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/institutional-gateway')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/integration-gateway')), false);
  });
});