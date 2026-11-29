import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ENVIRONMENT } from '@solstice/config';

import {
  HELIOS_NEXUS_COMMERCE_POSTURE,
  ENTERPRISE_GPU_PROCUREMENT_BUDGET_MINOR,
} from './constants.ts';
import {
  createInMemoryNexusPorts,
  fixtureCommercialMandate,
  fixtureDiscoveryCatalog,
  fixtureNegotiationPreferences,
  fixtureParticipantProfile,
  FIXTURE_NOW,
} from './fixtures.ts';
import { runEnterpriseGpuProcurementDemonstration } from './orchestrator.ts';
import { runAdversarialCommerceScenarios } from './adversarial.ts';
import { buildHeliosNexusAutonomousCommerceReadinessReport } from './readiness-report.ts';

describe('SFF3-052 Helios NEXUS autonomous commerce', () => {
  it('remains simulation-only without financial authority', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(HELIOS_NEXUS_COMMERCE_POSTURE.mayIssueExecutionAuthority, false);
    assert.equal(HELIOS_NEXUS_COMMERCE_POSTURE.liveFinancialExecutionEnabled, false);
  });

  it('runs enterprise GPU procurement demonstration with authorization path', async () => {
    const pending = await runEnterpriseGpuProcurementDemonstration({
      nowUtc: FIXTURE_NOW,
      profile: fixtureParticipantProfile(),
      preferences: fixtureNegotiationPreferences(),
      mandate: fixtureCommercialMandate(),
      ports: createInMemoryNexusPorts(),
      discoveryCatalog: fixtureDiscoveryCatalog(),
      principalApprovalGranted: false,
    });
    assert.equal(pending.agreementApproved, false);
    assert.ok(pending.stepsCompleted.length >= 7);
    assert.ok(pending.finalPriceMinor !== null);
    assert.ok(pending.finalPriceMinor! <= ENTERPRISE_GPU_PROCUREMENT_BUDGET_MINOR);

    const complete = await runEnterpriseGpuProcurementDemonstration({
      nowUtc: FIXTURE_NOW,
      profile: fixtureParticipantProfile(),
      preferences: fixtureNegotiationPreferences(),
      mandate: fixtureCommercialMandate(),
      ports: createInMemoryNexusPorts(),
      discoveryCatalog: fixtureDiscoveryCatalog(),
      principalApprovalGranted: true,
      settlementAuthorized: true,
    });
    assert.equal(complete.agreementApproved, true);
    assert.equal(complete.capacityReserved, true);
    assert.equal(complete.deliveryVerified, true);
    assert.equal(complete.settlementAuthorized, true);
    assert.ok(complete.verReceiptRef);
    assert.ok(complete.stepsCompleted.includes('16_performance_evaluation'));
  });

  it('blocks adversarial scenarios', () => {
    const rows = runAdversarialCommerceScenarios();
    assert.ok(rows.length >= 10);
    assert.ok(rows.every((row) => row.blocked));
  });

  it('readiness report stays non-production', () => {
    const report = buildHeliosNexusAutonomousCommerceReadinessReport();
    assert.equal(report.readyForProductionExecution, false);
    assert.equal(report.adversarialBlocked, report.adversarialTotal);
  });
});