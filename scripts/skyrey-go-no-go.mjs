#!/usr/bin/env node
/**
 * SkyRey Wave 11 P11.6 — go/no-go trust metrics report.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildGoNoGoReport,
  buildDefaultGoNoGoInputs,
  renderGoNoGoMarkdown,
  sealGoNoGoReportToVault,
} from '../packages/civic-integrity/src/assurance/go-no-go.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const INCIDENTS = join(ROOT, 'docs/assurance/skyrey-incidents.json');
const CONTRACTS = join(ROOT, 'docs/assurance/skyrey-design-partner-contracts.json');
const LATEST = join(ROOT, 'docs/assurance/skyrey-go-no-go-latest.json');

function gitSha() {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : 'unknown';
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

async function main() {
  const incidents = readJson(INCIDENTS);
  const contracts = readJson(CONTRACTS);
  const inputs = await buildDefaultGoNoGoInputs(incidents, contracts);
  const report = buildGoNoGoReport({
    ...inputs,
    runMetadata: Object.freeze({
      evaluatedAtUtc: new Date().toISOString(),
      gitSha: gitSha(),
    }),
  });
  const evidencePayloadSha256 = sealGoNoGoReportToVault(report);
  const envelope = Object.freeze({
    ...report,
    evidenceVaultPayloadSha256: evidencePayloadSha256,
  });
  writeFileSync(LATEST, `${JSON.stringify(envelope, null, 2)}\n`);
  writeFileSync(
    join(ROOT, 'docs/assurance/skyrey-go-no-go-latest.md'),
    `${renderGoNoGoMarkdown(report)}\n`,
  );
  console.log(
    JSON.stringify(
      {
        decision: report.decision,
        reportDigest: report.reportDigest,
        evidenceVaultPayloadSha256: evidencePayloadSha256,
        path: LATEST,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});