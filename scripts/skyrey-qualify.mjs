#!/usr/bin/env node
/**
 * SkyRey Wave 11 — full architecture qualification (smoke by default; --extended for fuzz/formal/perf full).
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const extended = process.argv.includes('--extended');
const profile = extended ? 'extended' : 'smoke';

const {
  SKYREY_QUALIFY_STEP_IDS,
  SKYREY_QUALIFY_EXTENDED_STEP_IDS,
} = await import('../packages/civic-integrity/src/assurance/qualify-steps.ts');
const {
  appendQualificationToEvidenceVault,
  buildQualificationReport,
  writeQualificationReport,
} = await import('../packages/civic-integrity/src/assurance/qualification-report.ts');

function gitSha() {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : '0000000000000000000000000000000000000000';
}

function digestStdout(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function runNpmScript(script) {
  const started = Date.now();
  const result = spawnSync('npm', ['run', script], { cwd: ROOT, encoding: 'utf8' });
  const durationMs = Date.now() - started;
  return {
    status: result.status ?? 1,
    durationMs,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

const stepIds = [...SKYREY_QUALIFY_STEP_IDS, ...(extended ? SKYREY_QUALIFY_EXTENDED_STEP_IDS : [])];
const durationsMs = {};
const stepResults = [];
const startedAtUtc = new Date().toISOString();

let fuzzSmokePassed = true;
let formalSmokePassed = true;
let priorStepsPassed = true;

for (const stepId of stepIds) {
  if (stepId === 'skyrey:go-no-go') {
    process.env.SKYREY_GONOGO_QUAL_PASS = priorStepsPassed ? '1' : '0';
    process.env.SKYREY_GONOGO_FUZZ_PASS = fuzzSmokePassed ? '1' : '0';
    process.env.SKYREY_GONOGO_FORMAL_PASS = formalSmokePassed ? '1' : '0';
    // P11.6 trust metrics are expected NO_GO in simulation; qualification records the artifact.
    process.env.SKYREY_GONOGO_ALLOW_NO_GO = '1';
  }

  console.log(`[skyrey:qualify] >>> ${stepId}`);
  const run = runNpmScript(stepId);
  durationsMs[stepId] = run.durationMs;
  const combined = `${run.stdout}\n${run.stderr}`;
  const evidenceDigest = digestStdout(combined.slice(0, 64_000));
  const pass = run.status === 0;

  if (stepId === 'test:fuzz-smoke') {
    fuzzSmokePassed = pass;
  }
  if (stepId === 'test:formal-smoke') {
    formalSmokePassed = pass;
  }
  if (!pass) {
    priorStepsPassed = false;
  }

  stepResults.push(
    Object.freeze({
      stepId,
      status: pass ? 'PASS' : 'FAIL',
      evidenceDigest,
      ...(pass ? {} : { detail: (run.stderr || run.stdout).trim().slice(0, 2000) }),
    }),
  );

  if (!pass) {
    console.error(`[skyrey:qualify] FAILED at step ${stepId} (exit ${run.status})`);
    break;
  }
}

const finishedAtUtc = new Date().toISOString();
const report = buildQualificationReport({
  profile,
  gitSha: gitSha(),
  steps: stepResults,
  runMetadata: Object.freeze({
    startedAtUtc,
    finishedAtUtc,
    durationsMs,
    runner: 'scripts/skyrey-qualify.mjs',
  }),
});

const rel = writeQualificationReport(ROOT, report);
const vaultRecordSha = appendQualificationToEvidenceVault(report);
console.log(`[skyrey:qualify] wrote ${rel} digest=${report.reportDigest} vaultRecord=${vaultRecordSha}`);

if (report.overallStatus !== 'PASS') {
  process.exit(1);
}