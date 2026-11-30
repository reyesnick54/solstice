#!/usr/bin/env node
/**
 * SFF3-057 adversarial security qualification runner (simulation only).
 * Does NOT constitute independent audit or penetration-test certification.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

const { runSff3InternalAdversarialSuites } = await import(
  '../packages/sovereign-financial-fabric/src/adversarial-security-qualification/orchestrator.ts'
);
const { runSff3ExtendedAdversarialSuites } = await import('../tests/sff3-057-cross-package-suites.ts');
const { evaluateReleaseBlockingPolicy } = await import(
  '../packages/sovereign-financial-fabric/src/adversarial-security-qualification/release-blocking-policy.ts'
);
const { buildSff3AdversarialQualificationReport } = await import(
  '../packages/sovereign-financial-fabric/src/adversarial-security-qualification/qualification-report.ts'
);

const internal = runSff3InternalAdversarialSuites(root);
const extended = runSff3ExtendedAdversarialSuites();
const suites = [...internal, ...extended];
const releaseBlock = evaluateReleaseBlockingPolicy(suites);
const report = buildSff3AdversarialQualificationReport({ repoRoot: root, suites, releaseBlock });

const outDir = join(root, 'dist/sff3-057-qualification');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'qualification-report.json'), JSON.stringify(report, null, 2));

console.log('SFF3-057 adversarial security qualification');
console.log(`  releaseSha: ${report.releaseSha}`);
console.log(`  suites: ${suites.length} (${suites.filter((s) => s.ok).length} ok)`);
console.log(`  releaseBlocked: ${report.releaseBlock.releaseBlocked}`);
console.log(`  output: ${join(outDir, 'qualification-report.json')}`);
console.log('Reminder: internal qualification is NOT independent security certification.');

if (report.releaseBlock.releaseBlocked) {
  for (const reason of report.releaseBlock.reasons) {
    console.error(`  BLOCK: ${reason}`);
  }
  process.exit(1);
}