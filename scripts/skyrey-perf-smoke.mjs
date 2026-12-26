#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildPerfQualifyPlan } from '../packages/civic-integrity/src/assurance/perf-qualify.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const plan = buildPerfQualifyPlan('PERF_SMOKE');
console.log(`[skyrey:perf-smoke] plan digest=${plan.digest}`);

for (const command of plan.benchCommands) {
  const [bin, ...args] = command.split(' ');
  const npmArgs = bin === 'sunrey-bench' ? ['run', 'sunrey-bench', '--', ...args] : ['run', bin, ...args];
  const result = spawnSync('npm', npmArgs, { cwd: ROOT, encoding: 'utf8', stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`[skyrey:perf-smoke] failed: ${command}`);
    process.exit(result.status ?? 1);
  }
}

const civicPerf = spawnSync('npm', ['run', 'skyrey:performance'], { cwd: ROOT, encoding: 'utf8', stdio: 'inherit' });
if (civicPerf.status !== 0) {
  console.error('[skyrey:perf-smoke] skyrey:performance failed');
  process.exit(civicPerf.status ?? 1);
}