import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  assertCapabilityStateLocked,
  buildCapabilityStateProof,
} from '../packages/civic-integrity/src/assurance/capability-state-proof.ts';
import {
  buildQualificationReport,
  digestExcludingRunMetadata,
} from '../packages/civic-integrity/src/assurance/qualification-report.ts';
import {
  QUALIFY_STEP_DEFINITIONS,
  SKYREY_QUALIFY_EXTENDED_STEP_IDS,
  SKYREY_QUALIFY_STEP_IDS,
} from '../packages/civic-integrity/src/assurance/qualify-steps.ts';
import type { QualificationStepResult } from '../packages/civic-integrity/src/assurance/qualification-report.ts';

const ROOT = process.cwd();

function loadPackageScripts(): Record<string, string> {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  return pkg.scripts;
}

describe('P11.10 SkyRey qualification orchestrator', () => {
  it('step list matches package.json scripts for every smoke step', () => {
    const scripts = loadPackageScripts();
    for (const stepId of SKYREY_QUALIFY_STEP_IDS) {
      assert.equal(typeof scripts[stepId], 'string', `missing npm script for ${stepId}`);
      const def = QUALIFY_STEP_DEFINITIONS.find((row) => row.id === stepId);
      assert.ok(def, stepId);
      assert.equal(def.npmScript, stepId);
    }
    for (const stepId of SKYREY_QUALIFY_EXTENDED_STEP_IDS) {
      assert.equal(typeof scripts[stepId], 'string', `missing npm script for extended ${stepId}`);
    }
  });

  it('qualification report digest excludes runMetadata', () => {
    const steps: QualificationStepResult[] = [
      Object.freeze({ stepId: 'integrity:check', status: 'PASS', evidenceDigest: 'a'.repeat(64) }),
    ];
    const baseMeta = {
      startedAtUtc: '2026-12-26T00:00:00.000Z',
      finishedAtUtc: '2026-12-26T00:01:00.000Z',
      durationsMs: { 'integrity:check': 1000 },
      runner: 'test',
    };
    const r1 = buildQualificationReport({
      profile: 'smoke',
      gitSha: 'b'.repeat(40),
      steps,
      runMetadata: baseMeta,
    });
    const r2 = buildQualificationReport({
      profile: 'smoke',
      gitSha: 'b'.repeat(40),
      steps,
      runMetadata: { ...baseMeta, durationsMs: { 'integrity:check': 2000 } },
    });
    assert.equal(digestExcludingRunMetadata(r1), digestExcludingRunMetadata(r2));
    assert.notEqual(r1.runMetadata.durationsMs['integrity:check'], r2.runMetadata.durationsMs['integrity:check']);
  });

  it('capability state proof rejects simulated drift doubles', () => {
    const proof = buildCapabilityStateProof();
    assert.doesNotThrow(() => assertCapabilityStateLocked(proof));
    assert.throws(() => assertCapabilityStateLocked(buildCapabilityStateProof({ testimonyVaultEnabled: true })));
    assert.throws(() => assertCapabilityStateLocked(buildCapabilityStateProof({ publicationEnabled: true })));
    const advanced = {
      ...proof,
      skyreyCapabilities: proof.skyreyCapabilities.map((cap, i) => (i === 0 ? { ...cap, releaseBuildActivation: 'ACTIVE' } : cap)),
    };
    assert.throws(() => assertCapabilityStateLocked(advanced));
    // Every SkyRey capability is refused as LICENSE_REQUIRED even on a release build with an operator.
    for (const cap of proof.skyreyCapabilities) assert.equal(cap.releaseBuildActivation, 'LICENSE_REQUIRED', cap.id);
  });

  it('completion report links only to paths that exist', () => {
    const rel = 'docs/architecture/SKYREY_COMPLETION_REPORT.md';
    const text = readFileSync(join(ROOT, rel), 'utf8');
    const links = [...text.matchAll(/\]\((docs\/[^)]+|packages\/[^)]+)\)/g)].map((m) => m[1]!);
    for (const path of links) {
      assert.equal(existsSync(join(ROOT, path)), true, `broken link: ${path}`);
    }
  });

  it('marks overall FAIL when any step fails', () => {
    const report = buildQualificationReport({
      profile: 'smoke',
      gitSha: 'c'.repeat(40),
      steps: [
        Object.freeze({ stepId: 'integrity:check', status: 'PASS', evidenceDigest: 'd'.repeat(64) }),
        Object.freeze({ stepId: 'lint:architecture', status: 'FAIL', evidenceDigest: 'e'.repeat(64) }),
      ],
      runMetadata: Object.freeze({
        startedAtUtc: '2026-12-26T00:00:00.000Z',
        finishedAtUtc: '2026-12-26T00:00:01.000Z',
        durationsMs: {},
        runner: 'test',
      }),
    });
    assert.equal(report.overallStatus, 'FAIL');
  });
});