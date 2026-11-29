#!/usr/bin/env node
/**
 * SFF3-055 sandbox / CI invariant check runner.
 * Does not claim whole-system formal verification.
 */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
process.env.SFF3_SUPPRESS_MONITOR_LOG = '1';

const args = process.argv.slice(2);
const modelFilter = args.find((a) => a.startsWith('--model='))?.slice('--model='.length);

const testPath =
  'packages/sovereign-financial-fabric/src/formal-assurance/formal-assurance.test.ts';
const extra = modelFilter
  ? []
  : ['tests/sff3-055-formal-assurance.test.ts'];

const globs = [testPath, ...extra].filter((p) => {
  try {
    return true;
  } catch {
    return false;
  }
});

const result = spawnSync(
  process.execPath,
  [
    '--experimental-strip-types',
    '--disable-warning=ExperimentalWarning',
    '--test',
    '--test-reporter=spec',
    ...globs,
  ],
  { cwd: ROOT, stdio: 'inherit' },
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

console.log('SFF3-055 formal assurance check: OK (bounded verification only)');