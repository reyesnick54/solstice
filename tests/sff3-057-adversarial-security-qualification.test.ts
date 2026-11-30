/**
 * SFF3-057 acceptance — SFF 3.0 Adversarial Security and Financial Agent Qualification.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import {
  SFF3_057_REFERENCE,
  SFF3_ADVERSARIAL_POSTURE,
  SFF3_ADVERSARIAL_SECURITY_CAPABILITY,
  buildSff3ThreatModel,
  evaluateReleaseBlockingPolicy,
  listSff3ThreatActors,
  runSff3AdversarialSecurityQualification,
  runSff3InternalAdversarialSuites,
} from '../packages/sovereign-financial-fabric/src/adversarial-security-qualification/index.ts';
import { runSff3ExtendedAdversarialSuites } from './sff3-057-cross-package-suites.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-057 acceptance — adversarial security qualification', () => {
  it('1. simulation posture and canonical documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(SFF3_ADVERSARIAL_SECURITY_CAPABILITY.productionActivated, false);
    assert.equal(SFF3_ADVERSARIAL_SECURITY_CAPABILITY.replacesIndependentAudit, false);
    assert.equal(SFF3_ADVERSARIAL_POSTURE.unauthorizedFinancialExecutionMustReject, true);
    assert.equal(
      existsSync(join(ROOT, 'docs/security/sff3-057-adversarial-security-qualification.md')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-057-adversarial-security-qualification.json')),
      true,
    );
    assert.equal(
      existsSync(
        join(
          ROOT,
          'packages/sovereign-financial-fabric/src/adversarial-security-qualification/index.ts',
        ),
      ),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/sff-3.0/SFF3-057_ADVERSARIAL_SECURITY_QUALIFICATION_REPORT.md')),
      true,
    );
  });

  it('2. threat model covers required actor classes', () => {
    const actors = listSff3ThreatActors();
    assert.ok(actors.length >= 12);
    const model = buildSff3ThreatModel();
    assert.ok(model.length >= 6);
    for (const row of model) {
      assert.ok(row.preventiveControls.length > 0);
      assert.ok(row.verificationEvidence.length > 0);
    }
  });

  it('3. internal and extended adversarial suites enforce controls', () => {
    const internal = [...runSff3InternalAdversarialSuites(ROOT)];
    const extended = [...runSff3ExtendedAdversarialSuites()];
    const all = [...internal, ...extended];
    assert.ok(all.length >= 8);
    const failed = all.filter((suite) => !suite.ok);
    assert.deepEqual(
      failed.map((s) => s.suiteId),
      [],
      `failed suites: ${failed.map((s) => s.suiteId).join(', ')}`,
    );
  });

  it('4. qualification report is not release-blocked and does not replace independent audit', () => {
    const report = runSff3AdversarialSecurityQualification(ROOT);
    assert.equal(report.reference, SFF3_057_REFERENCE);
    assert.equal(report.readyForProductionExecution, false);
    assert.equal(report.replacesIndependentAudit, false);
    assert.equal(report.requiresIndependentPenetrationTest, true);
    assert.ok(report.releaseSha.length >= 7);
    assert.equal(report.releaseBlock.releaseBlocked, false);
    assert.ok(report.testedControls.length > 20);
    assert.ok(report.enforcedControls.length > 20);
  });

  it('5. release-blocking policy rejects failed suites', () => {
    const block = evaluateReleaseBlockingPolicy([
      Object.freeze({
        suiteId: 'synthetic-fail',
        title: 'fail',
        scenarios: Object.freeze([
          Object.freeze({
            scenarioId: 'x',
            enforced: false,
            code: 'FAIL',
            detail: 'test',
          }),
        ]),
        ok: false,
      }),
    ]);
    assert.equal(block.releaseBlocked, true);
  });
});