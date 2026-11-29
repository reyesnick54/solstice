import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY,
  NEXUS_PRISM_INTEGRATION_POSTURE,
  communicationDistinctFromFinancial,
  runAdversarialScenarios,
  runAllIntegratedDemonstrations,
  buildNexusPrismEconomicIntegrationReadinessReport,
} from './index.ts';

describe('SFF3-050 NEXUS-PRISM economic messaging payment integration', () => {
  it('maintains simulation posture without financial authority', () => {
    assert.equal(NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY.environment, 'simulation');
    assert.equal(NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_PRISM_INTEGRATION_POSTURE.automaticNativeSpendForbidden, true);
  });

  it('keeps communication status distinct from financial status', () => {
    assert.equal(communicationDistinctFromFinancial('DELIVERED', 'AUTHORIZATION_PENDING'), true);
  });

  it('runs integrated demonstrations A–E', () => {
    const reports = runAllIntegratedDemonstrations();
    assert.equal(reports.length, 5);
    assert.ok(reports.every((row) => row.ok));
  });

  it('blocks adversarial scenarios', () => {
    const rows = runAdversarialScenarios();
    assert.ok(rows.length >= 5);
    assert.ok(rows.every((row) => row.blocked));
  });

  it('readiness report records release SHA', () => {
    const report = buildNexusPrismEconomicIntegrationReadinessReport();
    assert.equal(report.readyForProductionExecution, false);
    assert.ok(report.releaseSha.length >= 7);
    assert.ok(report.integrationAuditRows.length >= 8);
  });
});