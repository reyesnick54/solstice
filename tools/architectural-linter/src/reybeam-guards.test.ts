import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { lintReyBeamBoundary, lintReyBeamSource } from './reybeam-guards.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('ReyBeam boundary guards', () => {
  it('passes on the real repository tree', () => {
    assert.deepEqual(lintReyBeamBoundary(REPO_ROOT), []);
  });

  it('rejects a forbidden services import in packages/reybeam', () => {
    const rel = 'packages/reybeam/src/offline/relay.ts';
    const source = "import { api } from '../../../services/api/src/index.ts';\n";
    const findings = lintReyBeamSource(rel, source);
    const hit = findings.find((row) => row.rule === 'reybeam-imports-services');
    assert.ok(hit);
    assert.equal(hit.line, 1);
  });

  it('rejects a competing ReyBeam ledger package', () => {
    const dir = mkdtempSync(join(tmpdir(), 'solstice-reybeam-linter-'));
    mkdirSync(join(dir, 'packages/reybeam-ledger'), { recursive: true });
    writeFileSync(join(dir, 'packages/reybeam-ledger/index.ts'), 'export const x = 1;\n');
    const findings = lintReyBeamBoundary(dir);
    rmSync(dir, { recursive: true, force: true });
    const hit = findings.find((row) => row.rule === 'reybeam-competing-ledger-or-mint');
    assert.ok(hit);
  });

  it('fixture tree with a forbidden import fails ReyBeam guards', () => {
    const dir = mkdtempSync(join(tmpdir(), 'solstice-reybeam-fixture-'));
    mkdirSync(join(dir, 'packages/reybeam/src'), { recursive: true });
    writeFileSync(
      join(dir, 'packages/reybeam/src/violation.ts'),
      "import { x } from '../../../services/api/src/index.ts';\nexport const y = x;\n",
    );

    const findings = lintReyBeamBoundary(dir);
    rmSync(dir, { recursive: true, force: true });
    const hit = findings.find((row) => row.rule === 'reybeam-imports-services');
    assert.ok(hit);
  });

  it('registers ReyBeam guards in lint:architecture', () => {
    const cliSource = readFileSync(join(REPO_ROOT, 'tools/architectural-linter/src/cli.ts'), 'utf8');
    assert.match(cliSource, /lintReyBeamBoundary/);
    const result = spawnSync('npm', ['run', 'lint:architecture'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      shell: true,
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  });
});