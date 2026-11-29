import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateDeclaredChunks } from './constitution.ts';
import { evaluateCapability, loadManifest } from './manifest.ts';
import { lintSff3Boundary } from './sff3-guards.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-037 NEXUS Sovereign Inbox', () => {
  it('extends canonical NEXUS owner without competing packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-037-nexus-sovereign-inbox.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-037');
    assert.ok(declaration.requires.includes('sunrey-nexus-sovereign-inbox'));

    const manifest = loadManifest(REPO_ROOT);
    assert.equal(evaluateCapability(manifest, 'sunrey-nexus-sovereign-inbox').status, 'IMPLEMENTED');

    const evaluated = evaluateDeclaredChunks(REPO_ROOT, manifest).find((row) => row.chunk === 'SFF3-037');
    assert.ok(evaluated);
    assert.equal(evaluated.mustStop, false);
    assert.deepEqual(evaluated.missing, []);

    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/sovereign-inbox/service.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-037-sovereign-inbox.md')), true);
    assert.equal(lintSff3Boundary(REPO_ROOT).length, 0);
  });
});