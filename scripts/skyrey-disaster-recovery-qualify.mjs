#!/usr/bin/env node
/**
 * SkyRey Wave 11 P11.5 — civic disaster-recovery qualification runner.
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SKYREY_CIVIC_DR_BLOCKED,
  renderSkyreyCivicDrQualificationMarkdown,
  runSkyreyCivicDrQualification,
} from '../packages/civic-integrity/src/assurance/disaster-recovery.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOC = join(ROOT, 'docs/assurance/SKYREY_DISASTER_RECOVERY_QUALIFICATION.md');

function gitSha() {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : 'unknown';
}

async function main() {
  mkdirSync(dirname(DOC), { recursive: true });
  const qualification = await runSkyreyCivicDrQualification();
  const evaluatedAtUtc = new Date().toISOString();
  writeFileSync(
    DOC,
    `${renderSkyreyCivicDrQualificationMarkdown(qualification, { gitSha: gitSha(), evaluatedAtUtc })}\n`,
  );

  console.log(
    JSON.stringify(
      {
        marker: qualification.marker,
        qualified: qualification.qualified,
        blockers: qualification.blockers,
        backupDigest: qualification.report.backupDigest,
        doc: DOC,
      },
      null,
      2,
    ),
  );

  if (qualification.marker === SKYREY_CIVIC_DR_BLOCKED) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});