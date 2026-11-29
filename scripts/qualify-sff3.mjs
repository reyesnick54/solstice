#!/usr/bin/env node
/**
 * SFF3-059 — integrated SFF 3.0 performance and security qualification.
 */
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  options: {
    profile: { type: 'string', default: 'full' },
    out: { type: 'string' },
  },
  allowPositionals: true,
});

const profile = values.profile === 'ci' ? 'ci' : 'full';
const outDir = values.out;

const { runSff3Qualification } = await import('../performance/sff3/harness.ts');

console.log(`[qualify:sff3] profile=${profile}`);
const { report, outDir: written } = await runSff3Qualification({
  profile,
  outDir,
});

console.log(`[qualify:sff3] wrote ${written}`);
console.log(`[qualify:sff3] matrix rows=${report.matrix.length} blockers=${report.releaseBlockers.length}`);
if (report.releaseBlockers.length > 0) {
  for (const blocker of report.releaseBlockers) {
    console.error(`[qualify:sff3] BLOCKER: ${blocker}`);
  }
  process.exitCode = 1;
}