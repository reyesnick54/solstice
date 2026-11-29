import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  M2M_CAPABILITY_ID,
  NEXUS_MACHINE_ECONOMIC_COMMUNICATIONS_CAPABILITY,
  FIXTURE_CAPABILITY_AD,
  FIXTURE_NOW,
  runM2mSimulationScenarios,
  runGpuClusterCommercialSimulation,
  validateMachineEconomicMessage,
  createReplayTracker,
  createProductiveClaimLedger,
  fixtureGpuClusterProfile,
  fixtureOperatorMandate,
  assertUnitCombination,
  revokeDeviceCredential,
  fixtureDeviceCredential,
  buildMachineEconomicCommunicationProfile,
} from './index.ts';

describe('SFF3-045 NEXUS Machine Economic Communications', () => {
  it('keeps simulation posture without financial or mint authority', () => {
    assert.equal(NEXUS_MACHINE_ECONOMIC_COMMUNICATIONS_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_MACHINE_ECONOMIC_COMMUNICATIONS_CAPABILITY.mayMintNativeAsset, false);
    assert.equal(NEXUS_MACHINE_ECONOMIC_COMMUNICATIONS_CAPABILITY.mayControlPhysicalEquipment, false);
    assert.equal(M2M_CAPABILITY_ID, 'sunrey-nexus-machine-economic-communications');
  });

  it('validates signed capability advertisement', () => {
    const result = validateMachineEconomicMessage(FIXTURE_CAPABILITY_AD, {
      nowUtc: FIXTURE_NOW,
      profile: fixtureGpuClusterProfile(),
      mandate: fixtureOperatorMandate(),
      replay: createReplayTracker(),
      claimLedger: createProductiveClaimLedger(),
    });
    assert.equal(result.ok, true);
  });

  it('rejects incomparable units without conversion model', () => {
    const combo = assertUnitCombination(['GPU_HOUR', 'KILOWATT_HOUR'], []);
    assert.equal(combo.ok, false);
  });

  it('rejects revoked device credentials for new profiles', () => {
    const revoked = revokeDeviceCredential(fixtureDeviceCredential());
    const built = buildMachineEconomicCommunicationProfile({
      profileId: 'profile:revoked',
      machineIdentity: Object.freeze({
        machineId: 'machine:revoked',
        nexusEconomicIdentityRef: null,
        machineEconomyIdentityRef: null,
      }),
      productiveAssetRef: 'asset:1',
      assetOperatorRef: 'operator:1',
      controllingPrincipalRef: 'principal:1',
      deviceCredential: revoked,
      resourceClassification: 'GPU_COMPUTE_INFRASTRUCTURE',
      supportedServiceCapabilities: Object.freeze([]),
      jurisdictionCode: 'US-CA',
      operatorMandateRef: 'mandate:1',
      mandateVersion: '1',
      updatedAt: FIXTURE_NOW,
    });
    assert.equal('ok' in built && built.ok === false, true);
  });

  it('passes simulation scenarios', () => {
    const failed = runM2mSimulationScenarios().filter((row) => !row.passed);
    assert.deepEqual(failed, []);
  });

  it('runs GPU cluster end-to-end simulation', () => {
    const sim = runGpuClusterCommercialSimulation();
    assert.equal(sim.duplicateBlocked, true);
    assert.equal(sim.finalState.actualDeliveredService, 'GPU_HOUR:118');
  });
});