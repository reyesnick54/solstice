#!/usr/bin/env node
/**
 * SkyRey Wave 11 — full architecture qualification (smoke by default; --extended for fuzz/formal/perf full).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function readJson(rel) {
  try {
    return JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Deterministic evidence for a step: the digest of what the step checked or produced (never its
 * console output, which carries timings). Steps without an artifact record `stepId:status`.
 */
function stepEvidenceDigest(stepId, status) {
  const file = (rel) => {
    try {
      return sha256(readFileSync(join(ROOT, rel), 'utf8'));
    } catch {
      return null;
    }
  };
  let artifact = null;
  if (stepId === 'check:skyrey-threats') artifact = file('docs/architecture/threat-models/skyrey-threat-register.json');
  else if (stepId === 'check:skyrey-findings') artifact = file('docs/assurance/skyrey-findings.json');
  else if (stepId === 'skyrey:go-no-go') artifact = readJson('docs/assurance/skyrey-go-no-go-latest.json')?.reportDigest ?? null;
  else if (stepId === 'skyrey:audit-package') artifact = readJson('docs/assurance/skyrey-audit-package/manifest.json')?.digest ?? null;
  else if (stepId === 'skyrey:counsel-packs') {
    const dir = join(ROOT, 'docs/assurance/counsel-packs');
    const digests = existsSync(dir)
      ? readdirSync(dir).sort().map((topic) => readJson(`docs/assurance/counsel-packs/${topic}/manifest.json`)?.packDigest ?? '')
      : [];
    artifact = sha256(digests.join('\n'));
  } else if (stepId === 'skyrey:capability-state-proof') {
    artifact = file('packages/config/src/live-capabilities.ts');
  }
  return sha256(`${stepId}:${status}:${artifact ?? ''}`);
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
  const pass = run.status === 0;
  const evidenceDigest = stepEvidenceDigest(stepId, pass ? 'PASS' : 'FAIL');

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
      ...(pass ? {} : { detail: (run.stderr || run.stdout).trim().slice(-2000) }),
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