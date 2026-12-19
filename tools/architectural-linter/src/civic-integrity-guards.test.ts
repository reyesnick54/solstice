import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { lintCivicIntegrityBoundary, lintCivicIntegritySource } from './civic-integrity-guards.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('Civic Integrity boundary guards', () => {
  it('passes on the real repository tree', () => {
    assert.deepEqual(lintCivicIntegrityBoundary(REPO_ROOT), []);
  });

  it('rejects a forbidden Exchange import', () => {
    const rel = 'packages/civic-integrity/src/bad.ts';
    const source = "import { x } from '@solstice/sunrey-exchange';\n";
    const findings = lintCivicIntegritySource(rel, source);
    const hit = findings.find((row) => row.rule === 'civic-integrity-imports-exchange');
    assert.ok(hit);
  });

  it('rejects a competing CIP package path', () => {
    const dir = mkdtempSync(join(tmpdir(), 'solstice-cip-linter-'));
    mkdirSync(join(dir, 'packages/civic-integrity-v2'), { recursive: true });
    writeFileSync(join(dir, 'packages/civic-integrity-v2/index.ts'), 'export const x = 1;\n');
    const findings = lintCivicIntegrityBoundary(dir);
    rmSync(dir, { recursive: true, force: true });
    const hit = findings.find((row) => row.rule === 'civic-integrity-competing-owner');
    assert.ok(hit);
  });
});