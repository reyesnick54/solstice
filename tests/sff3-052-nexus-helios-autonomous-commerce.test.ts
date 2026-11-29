import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT } from '../packages/config/src/flags.ts';
import {
  HELIOS_NEXUS_AUTONOMOUS_COMMERCE_CAPABILITY_ID,
  HELIOS_NEXUS_COMMERCE_POSTURE,
  runEnterpriseGpuProcurementDemonstration,
  runAdversarialCommerceScenarios,
  fixtureParticipantProfile,
  fixtureNegotiationPreferences,
  fixtureCommercialMandate,
  fixtureDiscoveryCatalog,
  createInMemoryNexusPorts,
  FIXTURE_NOW,
} from '../packages/platform/src/helios/nexus-autonomous-commerce/index.ts';
import { describeHeliosNexusIntegrationWiring } from '../packages/sovereign-financial-fabric/src/nexus/helios-autonomous-commerce-integration/index.ts';
import { PrincipalAgentSpendingCoordinator } from '../packages/sunrey-agent/src/institutional-firewall/principal-limits.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';

const ROOT = join(import.meta.dirname, '..');
const NOW = asUtcInstant('2026-11-29T12:00:00.000Z');

describe('SFF3-052 — NEXUS-Helios autonomous economic negotiation integration', () => {
  it('documents integration without parallel packages', () => {
    assert.equal(existsSync(join(ROOT, 'docs/nexus/sff3-052-nexus-helios-autonomous-commerce.md')), true);
    assert.equal(existsSync(join(ROOT, 'docs/architecture/chunks/sff3-052-nexus-helios-autonomous-commerce.json')), true);
    assert.equal(existsSync('packages/helios-nexus'), false);
    assert.equal(existsSync('packages/platform/src/helios/nexus-autonomous-commerce/index.ts'), true);
  });

  it('remains simulation-only', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(HELIOS_NEXUS_COMMERCE_POSTURE.mayIssueExecutionAuthority, false);
    assert.equal(HELIOS_NEXUS_AUTONOMOUS_COMMERCE_CAPABILITY_ID, 'sunrey-helios-nexus-autonomous-commerce');
  });

  it('wires canonical NEXUS negotiation and capacity owners', () => {
    const wiring = describeHeliosNexusIntegrationWiring();
    assert.equal(wiring.requiresAuthorization, 'true');
    assert.equal(wiring.heliosAnalyzesOnly, 'true');
    assert.ok(Number(wiring.verifiedQuotes) >= 1);
  });

  it('runs full GPU procurement demonstration with settlement path', async () => {
    const result = await runEnterpriseGpuProcurementDemonstration({
      nowUtc: FIXTURE_NOW,
      profile: fixtureParticipantProfile(),
      preferences: fixtureNegotiationPreferences(),
      mandate: fixtureCommercialMandate(),
      ports: createInMemoryNexusPorts(),
      discoveryCatalog: fixtureDiscoveryCatalog(),
      principalApprovalGranted: true,
      settlementAuthorized: true,
    });
    assert.ok(result.selectedProviderRef);
    assert.ok(result.verReceiptRef);
    assert.equal(result.requiresHumanExecutionAuthority, true);
    assert.ok(result.stepsCompleted.length >= 14);
  });

  it('coordinates principal-level spending with ATLAS coordinator', async () => {
    const coordinator = new PrincipalAgentSpendingCoordinator();
    const first = await coordinator.tryReserveAtomic({
      principalId: 'principal:enterprise-sim-corp',
      institutionId: 'inst:sim',
      currency: 'USD',
      amountMinor: 600_00n,
      agentId: 'agent:a',
      now: NOW,
      expiresAt: asUtcInstant('2026-11-30T00:00:00.000Z'),
      dailyAggregateLimitMinor: 1_000_00n,
      maxExposureMinor: 1_000_00n,
    });
    const second = await coordinator.tryReserveAtomic({
      principalId: 'principal:enterprise-sim-corp',
      institutionId: 'inst:sim',
      currency: 'USD',
      amountMinor: 500_00n,
      agentId: 'agent:b',
      now: NOW,
      expiresAt: asUtcInstant('2026-11-30T00:00:00.000Z'),
      dailyAggregateLimitMinor: 1_000_00n,
      maxExposureMinor: 1_000_00n,
    });
    assert.equal(first.outcome, 'RESERVED');
    assert.equal(second.outcome, 'LIMIT_EXCEEDED');
  });

  it('passes adversarial suite', () => {
    const rows = runAdversarialCommerceScenarios();
    assert.ok(rows.every((row) => row.blocked));
  });
});