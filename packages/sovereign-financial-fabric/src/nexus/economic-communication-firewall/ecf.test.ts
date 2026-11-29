import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ECF_CAPABILITY, ECF_CAPABILITY_ID, ECF_REFERENCE } from './constants.ts';
import { runEcfAdversarialScenarios } from './scenarios.ts';
import { EconomicCommunicationFirewallService } from './service.ts';
import { baselineEvaluationInput } from './fixtures.ts';

describe('SFF3-041 NEXUS Economic Communication Firewall', () => {
  it('capability is simulation-only and non-authoritative', () => {
    assert.equal(ECF_REFERENCE, 'SFF3-041');
    assert.equal(ECF_CAPABILITY_ID, 'sunrey-nexus-economic-communication-firewall');
    assert.equal(ECF_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(ECF_CAPABILITY.mayPostJournal, false);
    assert.equal(ECF_CAPABILITY.mayInspectRelayPlaintext, false);
    assert.equal(ECF_CAPABILITY.preservesEndToEndEncryption, true);
  });

  it('produces EconomicCommunicationSecurityDecision fields', () => {
    const decision = new EconomicCommunicationFirewallService().evaluate(baselineEvaluationInput());
    assert.ok(decision.decisionId.length > 0);
    assert.equal(decision.trustScoreNote, 'TRUST_SCORE_NON_AUTHORITATIVE');
    assert.ok(decision.layersEvaluated.includes('ECONOMIC'));
  });

  it('passes adversarial scenarios A–M', () => {
    const failed = runEcfAdversarialScenarios().filter((row) => !row.passed);
    assert.deepEqual(
      failed.map((f) => `${f.scenario}: ${f.detail}`),
      [],
    );
  });
});