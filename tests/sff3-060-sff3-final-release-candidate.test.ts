/**
 * SFF3-060 acceptance — Sovereign Financial Fabric 3.0 Final Release Candidate.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import {
  SFF3_FINAL_RC_POSTURE,
  SFF3_FINAL_RELEASE_CANDIDATE_CAPABILITY,
  buildProductionActivationGateRegistry,
  buildSff30FinalReleaseReadinessReport,
  buildSff30FinalReleaseTruthAudit,
  runSff30PackageLevelDemonstrations,
} from '../packages/sovereign-financial-fabric/src/sff3-final-release-candidate/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-060 — SFF 3.0 Final Release Candidate', () => {
  it('1. simulation posture and canonical documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(SFF3_FINAL_RELEASE_CANDIDATE_CAPABILITY.productionActivated, false);
    assert.equal(SFF3_FINAL_RC_POSTURE.messagingCannotMoveMoney, true);
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-060-sff3-final-release-candidate.json')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/sff-3.0/SFF3_060_EXECUTIVE_ENGINEERING_CLOSURE.md')),
      true,
    );
    assert.equal(existsSync(join(ROOT, 'docs/operations/sff3-060-sandbox-deployment.md')), true);
  });

  it('2. truth audit inventory SFF3-001..050', () => {
    const audit = buildSff30FinalReleaseTruthAudit(ROOT);
    assert.equal(audit.schemaVersion, 'sff3-060-truth-audit-v1');
    assert.equal(audit.workPackages.length, 50);
    assert.equal(audit.summary.total, 50);
    assert.ok(audit.summary.implementedAndTested >= 35);
    assert.ok(audit.summary.runtimeVerified >= 5);
    assert.equal(audit.summary.notImplemented, 0);
  });

  it('3. production activation gates default disabled', () => {
    const gates = buildProductionActivationGateRegistry();
    assert.equal(gates.defaultUnapprovedDisabled, true);
    assert.ok(gates.gates.length >= 10);
    assert.ok(gates.gates.every((g) => g.activationStatus === 'DISABLED'));
    assert.ok(gates.gates.every((g) => g.configurationBypassPossible === false));
  });

  it('4. readiness report and sandbox designation', () => {
    const report = buildSff30FinalReleaseReadinessReport(ROOT);
    assert.equal(report.productionActivated, false);
    assert.equal(report.readyForProduction, false);
    assert.ok(report.releaseSha.length >= 7);
    assert.equal(report.designation, 'SANDBOX_RELEASE_CANDIDATE');
    assert.equal(report.readyForSandbox, true);
    assert.equal(report.qualificationMatrix.releaseCandidateDesignation, 'SANDBOX_RC');
    assert.equal(report.authorityMatrix.closedNativeAssetEnforcement.unauthorizedBridgeIntoNativeState, false);
  });

  it('5. package-level executive demonstration slice', () => {
    const demos = runSff30PackageLevelDemonstrations();
    assert.equal(demos.length, 5);
    assert.ok(demos.every((d) => d.simulated === true));
  });

  it('6. integrated executive demonstrations via API orchestration module', async () => {
    const { runSff30ExecutiveDemonstrations } = await import('../services/api/src/sff3-060-executive-demonstrations.ts');
    const bundle = await runSff30ExecutiveDemonstrations();
    assert.equal(bundle.simulated, true);
    assert.equal(bundle.demonstrations.length, 5);
    assert.equal(bundle.ok, true);
  });
});