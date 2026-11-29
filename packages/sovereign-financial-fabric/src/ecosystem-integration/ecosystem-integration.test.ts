import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  runAllEcosystemDemonstrations,
  runEcosystemAdversarialScenarios,
  buildSovereignEcosystemIntegrationAudit,
  buildSff3EconomicContext,
  SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY,
  ECOSYSTEM_FIXTURE_NOW,
} from './index.ts';

describe('SFF3-053 ecosystem integration unit', () => {
  it('capability posture forbids authority bypass', () => {
    assert.equal(SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY.mayPostJournal, false);
    assert.equal(SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY.productionActivated, false);
  });

  it('economic context includes correlation and consent fields', () => {
    const ctx = buildSff3EconomicContext({
      correlationId: 'corr:unit-053',
      createdAt: ECOSYSTEM_FIXTURE_NOW,
      economicActorRef: 'actor:1',
      controllingPrincipalRef: 'principal:1',
      economicIdentityRef: 'sei:1',
      economicActionRef: 'action:1',
      informationConsentRef: 'consent:1',
    });
    assert.equal(ctx.informationConsentRef, 'consent:1');
  });

  it('integration audit has no duplicate authorities', () => {
    const rows = buildSovereignEcosystemIntegrationAudit();
    assert.ok(rows.every((r) => !r.duplicateAuthority));
  });

  it('demonstrations and adversarial scenarios', () => {
    const demos = runAllEcosystemDemonstrations();
    assert.equal(demos.length, 5);
    assert.ok(demos.every((d) => d.ok));
    const adv = runEcosystemAdversarialScenarios();
    assert.ok(adv.every((r) => r.blocked));
  });
});