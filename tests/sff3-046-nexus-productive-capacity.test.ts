import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY,
  NEXUS_PRODUCTIVE_CAPACITY_REFERENCE,
  runProductiveCapacitySimulationScenarios,
} from '../packages/sovereign-financial-fabric/src/nexus/productive-capacity/index.ts';

describe('SFF3-046 — NEXUS Productive Capacity Discovery and Reservation Protocol', () => {
  it('registers reference and capability invariants', () => {
    assert.equal(NEXUS_PRODUCTIVE_CAPACITY_REFERENCE, 'SFF3-046');
    assert.equal(NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY.capabilityId, 'sunrey-nexus-productive-capacity-protocol');
    assert.equal(NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY.mayAlterMonetarySupply, false);
  });

  it('runs simulation scenario registry', () => {
    runProductiveCapacitySimulationScenarios();
  });
});