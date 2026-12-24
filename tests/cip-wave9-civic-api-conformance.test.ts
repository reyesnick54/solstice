import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = join(import.meta.dirname, '..');

describe('P9.10 civic API conformance', () => {
  it('passes every check against the mounted routes and the published specs', () => {
    const out = execFileSync(
      process.execPath,
      ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'tests/conformance/civic-api/run.mjs', '--no-write'],
      { cwd: ROOT, encoding: 'utf8' },
    );
    assert.match(out, /civic API conformance: PASS/);
  });

  it('the committed report is a passing run', () => {
    const report = JSON.parse(readFileSync(join(ROOT, 'tests/conformance/civic-api/latest-report.json'), 'utf8'));
    assert.equal(report.status, 'PASS');
    assert.equal(report.failed, 0);
    assert.ok(report.checks > 200);
  });
});
