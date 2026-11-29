import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';

import { ENVIRONMENT } from '../packages/config/src/flags.ts';
import { PrincipalAgentSpendingCoordinator } from '../packages/sunrey-agent/src/institutional-firewall/principal-limits.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import {
  NEGOTIATION_CAPABILITY_ID,
  NEGOTIATION_SIMULATION_POSTURE,
  NexusAgentCommerceSdk,
  runGpuComputeNegotiationSimulation,
} from '../packages/sovereign-financial-fabric/src/nexus/agent-negotiation/index.ts';

const NOW = asUtcInstant('2026-11-29T12:00:00.000Z');

describe('SFF3-044 — NEXUS Agent-to-Agent Economic Negotiation Engine', () => {
  it('documents negotiation without parallel nexus packages', () => {
    assert.equal(existsSync('docs/nexus/sff3-044-nexus-agent-negotiation.md'), true);
    assert.equal(existsSync('docs/architecture/chunks/sff3-044-nexus-agent-negotiation.json'), true);
    assert.equal(existsSync('packages/nexus-agent-negotiation'), false);
    assert.equal(
      existsSync('packages/sovereign-financial-fabric/src/nexus/agent-negotiation/index.ts'),
      true,
    );
  });

  it('remains simulation-only and never grants unrestricted financial authority', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(NEGOTIATION_SIMULATION_POSTURE.mayInventBudget, false);
    assert.equal(NEGOTIATION_CAPABILITY_ID, 'sunrey-nexus-agent-negotiation');
    const sim = runGpuComputeNegotiationSimulation();
    assert.equal(sim.requiresAuthorization, true);
  });

  it('demonstrates GPU procurement, explainable recommendation, and PEI proposal', () => {
    const sim = runGpuComputeNegotiationSimulation();
    assert.equal(sim.discoveredProviders, 5);
    assert.equal(sim.verifiedQuotes, 5);
    assert.ok(sim.selected);
    assert.match(sim.recommendation, /independent principal authorization/i);
    assert.ok(sim.peiMaterial?.termsCommitment);
    assert.ok(sim.replayDigest.length > 0);
  });

  it('integrates principal-level shared budget controls via ATLAS coordinator', async () => {
    const coordinator = new PrincipalAgentSpendingCoordinator();
    const first = await coordinator.tryReserveAtomic({
      principalId: 'principal:corp-acme',
      institutionId: 'inst:acme',
      currency: 'USD',
      amountMinor: 35_000_00n,
      agentId: 'agent:a',
      now: NOW,
      expiresAt: asUtcInstant('2026-11-30T00:00:00.000Z'),
      dailyAggregateLimitMinor: 60_000_00n,
      maxExposureMinor: 60_000_00n,
    });
    const second = await coordinator.tryReserveAtomic({
      principalId: 'principal:corp-acme',
      institutionId: 'inst:acme',
      currency: 'USD',
      amountMinor: 30_000_00n,
      agentId: 'agent:b',
      now: NOW,
      expiresAt: asUtcInstant('2026-11-30T00:00:00.000Z'),
      dailyAggregateLimitMinor: 60_000_00n,
      maxExposureMinor: 60_000_00n,
    });
    assert.equal(first.outcome, 'RESERVED');
    assert.equal(second.outcome, 'LIMIT_EXCEEDED');
  });

  it('passes SDK simulation and adversarial suites', () => {
    const failed = NexusAgentCommerceSdk.runScenarios().filter((row) => !row.passed);
    assert.deepEqual(failed, []);
    const adv = NexusAgentCommerceSdk.runAdversarialScenarios().filter((row) => !row.passed);
    assert.deepEqual(adv, []);
  });
});