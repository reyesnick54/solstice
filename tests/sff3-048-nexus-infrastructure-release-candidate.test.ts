/**
 * SFF3-048 acceptance — NEXUS Economic Communication Network Release Candidate.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import {
  NEXUS_INFRASTRUCTURE_RC_CAPABILITY,
  NEXUS_INFRASTRUCTURE_RC_POSTURE,
  buildNexusInfrastructureReleaseCandidateReadinessReport,
  buildNexusWorkPackageTruthAudit,
  describeThirdPartyRelayIsolation,
  runNexusInfrastructureSandboxE2e,
  runNexusProtocolConformanceSuite,
  validateRelayOperatorConfiguration,
} from '../packages/sovereign-financial-fabric/src/nexus/infrastructure-release-candidate/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-048 acceptance — NEXUS Infrastructure Release Candidate', () => {
  it('1. simulation posture and canonical documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(NEXUS_INFRASTRUCTURE_RC_CAPABILITY.productionActivated, false);
    assert.equal(NEXUS_INFRASTRUCTURE_RC_POSTURE.downgradeToInsecureProtocolForbidden, true);
    assert.equal(existsSync(join(ROOT, 'docs/nexus/sff3-048-nexus-infrastructure-release-candidate.md')), true);
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-048-nexus-infrastructure-release-candidate.json')),
      true,
    );
    assert.equal(existsSync(join(ROOT, 'docs/nexus/NEXUS_PROTOCOL_SPECIFICATION.md')), true);
    assert.equal(existsSync(join(ROOT, 'docs/developers/nexus-relay-operator-guide.md')), true);
  });

  it('2. truth audit for SFF3-034..040', () => {
    const audit = buildNexusWorkPackageTruthAudit(ROOT);
    assert.equal(audit.sff3048.implementationStatus, 'IMPLEMENTED');
    assert.equal(audit.nexusFoundation.implementedCount, 7);
    assert.equal(audit.crossCutting.length, 7);
  });

  it('3. third-party relay isolation boundaries', () => {
    const isolation = describeThirdPartyRelayIsolation();
    assert.equal(isolation.relayMayAccessSunReyCustodyKeys, false);
    assert.equal(isolation.relayMayAccessCustomerPlaintext, false);
    const toolkit = validateRelayOperatorConfiguration(ROOT);
    assert.equal(toolkit.ok, true);
  });

  it('4. readiness report records release SHA, benchmarks, and audit requirements', () => {
    const report = buildNexusInfrastructureReleaseCandidateReadinessReport(ROOT);
    assert.equal(report.readyForProductionExecution, false);
    assert.ok(report.releaseSha.length >= 7);
    assert.ok(report.unresolvedLimitations.length > 0);
    assert.ok(report.independentSecurityAuditRequirements.length > 0);
    assert.equal(report.benchmarks.measured, true);
    assert.equal(report.conformance.ok, true);
    assert.ok(report.sbom.directDependencies.length >= 3);
  });

  it('5. integrated sandbox demonstration (15 steps)', async () => {
    const demo = await runNexusInfrastructureSandboxE2e(ROOT);
    assert.equal(demo.ok, true);
    assert.equal(demo.steps.length, 15);
    assert.equal(demo.nexusNeverIssuedExecutionAuthority, true);
    assert.equal(demo.relayFailureWithoutEligibleMessageLoss, true);
    assert.equal(demo.financialEvidenceReconstructable, true);
  });

  it('6. protocol conformance suite', () => {
    const suite = runNexusProtocolConformanceSuite(ROOT);
    assert.equal(suite.ok, true);
    assert.equal(suite.empScenarios.failed, 0);
  });
});