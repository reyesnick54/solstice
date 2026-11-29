import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  M2M_CAPABILITY_ID,
  M2M_AUDIT_INVENTORY,
  runM2mSimulationScenarios,
  runGpuClusterCommercialSimulation,
  FIXTURE_CAPABILITY_AD,
  FIXTURE_NOW,
  validateMachineEconomicMessage,
  createReplayTracker,
  createProductiveClaimLedger,
  fixtureGpuClusterProfile,
  fixtureOperatorMandate,
  machineGateway,
} from '../packages/sovereign-financial-fabric/src/nexus/machine-economic-communications/index.ts';

describe('SFF3-045 NEXUS Machine Economic Communications acceptance', () => {
  it('documents M2M without competing nexus packages', () => {
    assert.equal(existsSync('docs/nexus/sff3-045-nexus-machine-economic-communications.md'), true);
    assert.equal(existsSync('docs/architecture/chunks/sff3-045-nexus-machine-economic-communications.json'), true);
    assert.equal(existsSync('packages/nexus'), false);
    assert.equal(
      existsSync('packages/sovereign-financial-fabric/src/nexus/machine-economic-communications/index.ts'),
      true,
    );
  });

  it('reuses canonical machine and identity owners in audit inventory', () => {
    assert.equal(M2M_AUDIT_INVENTORY.machineEconomyIdentity.owner.includes('machine-economy'), true);
    assert.equal(M2M_AUDIT_INVENTORY.nexusSovereignEconomicIdentity.owner.includes('identity'), true);
    assert.equal(M2M_CAPABILITY_ID, 'sunrey-nexus-machine-economic-communications');
  });

  it('validates gateway trust assumptions isolate industrial control', () => {
    for (const transport of machineGateway.GATEWAY_TRANSPORT_KINDS) {
      const trust = machineGateway.GATEWAY_TRUST_BY_TRANSPORT[transport];
      assert.equal(trust.industrialControlNetworkIsolated, true);
      assert.equal(trust.economicPlaneOnly, true);
    }
  });

  it('validates signed economic messages', () => {
    const result = validateMachineEconomicMessage(FIXTURE_CAPABILITY_AD, {
      nowUtc: FIXTURE_NOW,
      profile: fixtureGpuClusterProfile(),
      mandate: fixtureOperatorMandate(),
      replay: createReplayTracker(),
      claimLedger: createProductiveClaimLedger(),
    });
    assert.equal(result.ok, true);
  });

  it('passes simulation scenarios and GPU cluster flow', () => {
    const failed = runM2mSimulationScenarios().filter((row) => !row.passed);
    assert.deepEqual(failed, []);
    const sim = runGpuClusterCommercialSimulation();
    assert.equal(sim.finalState.commerciallyReservedCapacity, '120');
  });
});