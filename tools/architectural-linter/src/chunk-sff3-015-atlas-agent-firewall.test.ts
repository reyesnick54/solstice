import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateDeclaredChunks } from './constitution.ts';
import { evaluateCapability, loadManifest } from './manifest.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-015 ATLAS agent financial firewall', () => {
  it('extends sunrey-agent without a competing agent authority package', () => {
    const declarationPath = join(REPO_ROOT, 'docs/architecture/chunks/sff3-015-atlas-agent-firewall.json');
    assert.equal(existsSync(declarationPath), true);
    const declaration = JSON.parse(readFileSync(declarationPath, 'utf8')) as {
      readonly chunk: string;
      readonly requires: readonly string[];
    };
    assert.equal(declaration.chunk, 'SFF3-015');
    assert.ok(declaration.requires.includes('sunrey-user-agent-mandates'));
    assert.ok(declaration.requires.includes('sunrey-atlas-agent-financial-firewall'));

    const manifest = loadManifest(REPO_ROOT);
    assert.equal(evaluateCapability(manifest, 'sunrey-atlas-agent-financial-firewall').status, 'IMPLEMENTED');
    assert.equal(evaluateCapability(manifest, 'sunrey-atlas-agent-financial-firewall').owner, 'packages/sunrey-agent');
    const declared = evaluateDeclaredChunks(REPO_ROOT, manifest).find((evaluation) => evaluation.chunk === 'SFF3-015');
    assert.ok(declared);
    assert.equal(declared.mustStop, false);
    assert.deepEqual(declared.missing, []);

    assert.equal(existsSync(join(REPO_ROOT, 'docs/operations/sff3-015-atlas-agent-financial-firewall.md')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/sunrey-agent/src/institutional-firewall/gateway.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/agent-firewall')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/atlas-agent')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/institutional-agent-authority')), false);
  });
});