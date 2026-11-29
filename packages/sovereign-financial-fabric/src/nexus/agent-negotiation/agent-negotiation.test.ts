import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { NEGOTIATION_CAPABILITY_ID, NEGOTIATION_SIMULATION_POSTURE } from './constants.ts';
import { manifestNeverExposesConfidentialMandates, publicDiscoverableManifest } from './manifest.ts';
import { runGpuComputeNegotiationSimulation } from './engine.ts';
import { runAdversarialNegotiationScenarios } from './adversarial.ts';
import { runNegotiationSimulationScenarios } from './scenarios.ts';
import { NexusAgentCommerceSdk } from './sdk.ts';
import { simulationProviderManifests } from './fixtures.ts';

describe('SFF3-044 NEXUS agent negotiation engine', () => {
  it('exposes simulation posture without execution authority', () => {
    assert.equal(NEGOTIATION_SIMULATION_POSTURE.mayIssueExecutionAuthority, false);
    assert.equal(NEGOTIATION_CAPABILITY_ID, 'sunrey-nexus-agent-negotiation');
  });

  it('never publishes confidential manifest fields', () => {
    for (const manifest of simulationProviderManifests()) {
      const pub = publicDiscoverableManifest(manifest);
      assert.equal(manifestNeverExposesConfidentialMandates(pub), true);
      assert.equal('privateOperational' in pub, false);
    }
  });

  it('runs GPU compute procurement simulation', () => {
    const result = runGpuComputeNegotiationSimulation();
    assert.equal(result.discoveredProviders, 5);
    assert.equal(result.verifiedQuotes, 5);
    assert.ok(result.selected);
    assert.equal(result.selected!.quote.providerAgentRef, 'agent:gpu-provider-alpha');
    assert.ok(result.peiMaterial);
    assert.equal(result.requiresAuthorization, true);
  });

  it('passes adversarial scenarios', () => {
    const failed = runAdversarialNegotiationScenarios().filter((row) => !row.passed);
    assert.deepEqual(failed, []);
  });

  it('passes bundled scenarios via SDK', () => {
    const failed = NexusAgentCommerceSdk.runScenarios().filter((row) => !row.passed);
    assert.deepEqual(failed, []);
    const simFailed = runNegotiationSimulationScenarios().filter((row) => !row.passed);
    assert.deepEqual(simFailed, []);
  });
});