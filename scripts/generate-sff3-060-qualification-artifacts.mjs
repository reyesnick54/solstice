#!/usr/bin/env node
/**
 * SFF3-060 qualification artifact generator (evidence only).
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs/architecture/sff-3.0');

async function main() {
  const { buildSff30FinalReleaseReadinessReport } = await import(
    '../packages/sovereign-financial-fabric/src/sff3-final-release-candidate/readiness-report.ts'
  );

  fs.mkdirSync(OUT, { recursive: true });
  const commit = execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  const report = buildSff30FinalReleaseReadinessReport(ROOT, commit);

  fs.writeFileSync(
    path.join(OUT, 'SFF3_060_IMPLEMENTATION_TRUTH_INVENTORY.json'),
    `${JSON.stringify(report.truthAudit, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(OUT, 'SFF3_060_RELEASE_QUALIFICATION_MATRIX.json'),
    `${JSON.stringify(report.qualificationMatrix, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(OUT, 'SFF3_060_PRODUCTION_ACTIVATION_GATE_REGISTRY.json'),
    `${JSON.stringify(report.productionActivationGates, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(OUT, 'SFF3_060_READINESS_REPORT.json'),
    `${JSON.stringify(
      {
        reference: 'SFF3-060',
        releaseSha: report.releaseSha,
        designation: report.designation,
        readyForSandbox: report.readyForSandbox,
        environment: report.environment,
        generatedAt: report.generatedAt,
      },
      null,
      2,
    )}\n`,
  );

  const ciNote = {
    reference: 'SFF3-060',
    releaseSha: commit,
    qualificationCommand: 'npm run ci',
    generatedAt: new Date().toISOString(),
    note: 'Run npm run ci locally or in GitHub Actions for full pass/fail counts. This file records SHA and command only unless CI output is appended by the operator.',
  };
  fs.writeFileSync(path.join(OUT, 'SFF3_060_CI_QUALIFICATION_RESULTS.json'), `${JSON.stringify(ciNote, null, 2)}\n`);

  console.log(`[SFF3-060] artifacts written for ${commit}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});