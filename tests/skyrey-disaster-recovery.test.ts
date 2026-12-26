/**
 * SkyRey Wave 11 — civic disaster-recovery qualification (P11.5).
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  SKYREY_CIVIC_DR_BLOCKED,
  SKYREY_CIVIC_DR_QUALIFIED,
  evaluateSkyreyCivicDrQualification,
  renderSkyreyCivicDrQualificationMarkdown,
  runSkyreyCivicDrHarness,
  runSkyreyCivicDrQualification,
} from '../packages/civic-integrity/src/assurance/disaster-recovery.ts';
import { loadIntegrityFixtureCatalog } from '../packages/civic-integrity/src/integrity-read/fixture-catalog.ts';

const ROOT = process.cwd();
const DOC = join(ROOT, 'docs/assurance/SKYREY_DISASTER_RECOVERY_QUALIFICATION.md');

describe('SkyRey P11.5 — civic disaster recovery', () => {
  it('simulation harness qualifies with SKYREY_CIVIC_DR_QUALIFIED', async () => {
    const qualification = await runSkyreyCivicDrQualification();
    assert.equal(qualification.marker, SKYREY_CIVIC_DR_QUALIFIED);
    assert.equal(qualification.qualified, true);
    assert.equal(qualification.blockers.length, 0);
    assert.ok(qualification.report.backupDigest.length === 64);
    assert.match(qualification.report.engineeringSlo.disclaimer, /Not contractual production/);
  });

  it('blocks when a harness step fails', async () => {
    const catalog = await loadIntegrityFixtureCatalog();
    const report = runSkyreyCivicDrHarness(catalog);
    const failedStep = { ...report.steps[0]!, pass: false, detail: 'simulated' };
    const blocked = evaluateSkyreyCivicDrQualification({
      ...report,
      steps: Object.freeze([failedStep, ...report.steps.slice(1)]),
    });
    assert.equal(blocked.marker, SKYREY_CIVIC_DR_BLOCKED);
    assert.ok(blocked.blockers.some((line) => line.startsWith('step:')));
  });

  it('renders qualification markdown', async () => {
    const qualification = await runSkyreyCivicDrQualification();
    const md = renderSkyreyCivicDrQualificationMarkdown(qualification, {
      gitSha: 'a'.repeat(40),
      evaluatedAtUtc: '2026-12-26T00:00:00.000Z',
    });
    assert.match(md, /SkyRey civic disaster recovery qualification/);
    assert.match(md, /SKYREY_CIVIC_DR_QUALIFIED/);
  });

  it('qualification doc is produced by the P11.5 runner', () => {
    if (!existsSync(DOC)) {
      assert.fail('run npm run skyrey:disaster-recovery:qualify to generate SKYREY_DISASTER_RECOVERY_QUALIFICATION.md');
    }
  });
});