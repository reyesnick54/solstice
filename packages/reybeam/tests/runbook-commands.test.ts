import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { REYBEAM_RUNBOOK_COMMANDS } from '../src/ops/runbook-commands.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..');

describe('ReyBeam runbook command references', () => {
  it('runbooks exist on disk', () => {
    const paths = new Set(REYBEAM_RUNBOOK_COMMANDS.map((row) => row.runbookPath));
    for (const rel of paths) {
      assert.equal(existsSync(join(ROOT, rel)), true, rel);
    }
  });

  it('npm scripts referenced by runbooks exist in root package.json', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };
    const scripts = pkg.scripts ?? {};
    for (const row of REYBEAM_RUNBOOK_COMMANDS) {
      if (row.npmScript.startsWith('test ')) {
        continue;
      }
      if (row.npmScript === 'sunrey-ops') {
        assert.equal(typeof scripts['sunrey-ops'], 'string');
        continue;
      }
      assert.equal(typeof scripts[row.npmScript], 'string', row.npmScript);
    }
  });

  it('reybeam-ops CLI script exists', () => {
    assert.equal(existsSync(join(ROOT, 'scripts/reybeam-ops.mjs')), true);
  });
});