import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-042 NEXUS commercial documents constitution', () => {
  it('extends canonical NEXUS without parallel commercial document packages', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-042-nexus-commercial-documents.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-042');
    assert.ok(declaration.requires.includes('sunrey-nexus-commercial-documents'));

    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-commercial-documents');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(capability.owner, 'packages/sovereign-financial-fabric/src/nexus/commercial-documents');

    assert.equal(existsSync(join(REPO_ROOT, 'packages/commercial-documents')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/nexus-invoices')), false);
    assert.equal(
      existsSync(join(REPO_ROOT, 'packages/sovereign-financial-fabric/src/nexus/commercial-documents/index.ts')),
      true,
    );
    assert.equal(existsSync(join(REPO_ROOT, 'docs/nexus/sff3-042-nexus-commercial-documents.md')), true);
  });
});