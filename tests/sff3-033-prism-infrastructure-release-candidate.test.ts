/**
 * SFF3-033 acceptance — PRISM Infrastructure Release Candidate.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import {
  PRISM_INFRASTRUCTURE_RC_CAPABILITY,
  PRISM_INFRASTRUCTURE_RC_POSTURE,
  buildPrismInfrastructureReleaseCandidateReadinessReport,
  buildPrismWorkPackageTruthAudit,
  runPrismInfrastructureSandboxE2e,
} from '../packages/payments/src/prism-infrastructure-release-candidate/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-033 acceptance — PRISM Infrastructure Release Candidate', () => {
  it('1. simulation posture and canonical documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(PRISM_INFRASTRUCTURE_RC_CAPABILITY.productionActivated, false);
    assert.equal(PRISM_INFRASTRUCTURE_RC_CAPABILITY.mayFreezeForPriceSupport, false);
    assert.equal(PRISM_INFRASTRUCTURE_RC_POSTURE.arbitraryWithdrawalFreezeForbidden, true);
    assert.equal(existsSync(join(ROOT, 'docs/payments/sff3-033-prism-infrastructure-release-candidate.md')), true);
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-033-prism-infrastructure-release-candidate.json')),
      true,
    );
    assert.equal(existsSync(join(ROOT, 'docs/developers/prism-infrastructure-integration-guide.md')), true);
    assert.equal(existsSync(join(ROOT, 'docs/operations/sff3-033-prism-recovery-runbooks.md')), true);
  });

  it('2. truth audit for SFF3-019..032', () => {
    const audit = buildPrismWorkPackageTruthAudit(ROOT);
    assert.equal(audit.sff3033.chunk, 'SFF3-033');
    assert.equal(audit.sff3033.implementationStatus, 'IMPLEMENTED');
    assert.ok(audit.sff3019To030.rows.length >= 12);
  });

  it('3. readiness report records release SHA and limitations', () => {
    const report = buildPrismInfrastructureReleaseCandidateReadinessReport(ROOT);
    assert.equal(report.readyForProductionExecution, false);
    assert.ok(report.releaseSha.length >= 7);
    assert.ok(report.unresolvedLimitations.length > 0);
    assert.ok(report.futureProductionActivationRequirements.length > 0);
  });

  it('4. integrated sandbox demonstration', async () => {
    const demo = await runPrismInfrastructureSandboxE2e(ROOT);
    assert.equal(demo.ok, true);
    assert.equal(demo.steps.length, 12);
    assert.equal(demo.duplicatePayoutPrevented, true);
    assert.equal(demo.atlasEvidenceSealed, true);
    assert.equal(demo.stressEngineRan, true);
  });
});