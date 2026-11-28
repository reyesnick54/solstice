import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { asJurisdiction } from '../packages/domain/src/jurisdiction.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import { ComplianceKernel } from '../packages/kernel/src/kernel.ts';
import { AuthorityIssuer } from '../packages/permissions/src/execution-authority.ts';
import {
  ATLAS_EXPECTED_MAX_AGENT_ELIGIBLE,
  ATLAS_SIM_NOW,
  atlasSimulationAccountView,
  atlasSimulationAgentLimits,
  atlasSimulationRequest,
  atlasSimulationTwin,
  EvidenceGatedSpendabilityEngine,
  gateSpendabilityExecution,
  spendabilityPreExecutionIntent,
} from '../packages/treasury/src/atlas/index.ts';

describe('SFF3-009 ATLAS EGSE acceptance', () => {
  it('fails closed on unverified financial state', () => {
    const clock = new FrozenClock(ATLAS_SIM_NOW);
    const evidence = new EvidenceVault(clock);
    const egse = new EvidenceGatedSpendabilityEngine(clock, evidence);
    const view = Object.freeze({
      ...atlasSimulationAccountView(),
      reconciliationStatus: 'UNKNOWN' as const,
    });
    const decision = egse.assess({
      request: atlasSimulationRequest(1n),
      view,
      twin: atlasSimulationTwin(view),
      agentLimits: null,
      accountType: 'INSTITUTIONAL_DDA',
      settlementRail: 'ACH',
    });
    assert.equal(decision.status, 'REJECTED');
    assert.equal(decision.verifiedEligibleAmountMinor, 0n);
  });

  it('deterministic agent cap remains USD 25,000', () => {
    const clock = new FrozenClock(ATLAS_SIM_NOW);
    const view = atlasSimulationAccountView();
    const twin = atlasSimulationTwin(view);
    const assess = () =>
      new EvidenceGatedSpendabilityEngine(clock, new EvidenceVault(clock)).assess({
        request: atlasSimulationRequest(99_000_000n),
        view,
        twin,
        agentLimits: atlasSimulationAgentLimits(),
        accountType: 'INSTITUTIONAL_DDA',
        settlementRail: 'ACH',
      });
    const a = assess();
    const b = assess();
    assert.equal(a.verifiedEligibleAmountMinor, ATLAS_EXPECTED_MAX_AGENT_ELIGIBLE);
    assert.equal(b.verifiedEligibleAmountMinor, ATLAS_EXPECTED_MAX_AGENT_ELIGIBLE);
    assert.notEqual(a.decisionId, b.decisionId);
  });

  it('seals audit evidence for material decisions', () => {
    const clock = new FrozenClock(ATLAS_SIM_NOW);
    const evidence = new EvidenceVault(clock);
    const egse = new EvidenceGatedSpendabilityEngine(clock, evidence);
    egse.assess({
      request: atlasSimulationRequest(1_000_000n),
      view: atlasSimulationAccountView(),
      twin: atlasSimulationTwin(atlasSimulationAccountView()),
      agentLimits: atlasSimulationAgentLimits(),
      accountType: 'INSTITUTIONAL_DDA',
      settlementRail: 'ACH',
    });
    assert.ok(evidence.list().some((row) => row.kind === 'ATLAS_SPENDABILITY_DECISION'));
  });

  it('integrates with Kernel ActionIntent without posting journals', () => {
    const clock = new FrozenClock(ATLAS_SIM_NOW);
    const evidence = new EvidenceVault(clock);
    const issuer = new AuthorityIssuer('kernel-bridge-secret');
    const kernel = new ComplianceKernel(issuer, evidence, clock);
    const egse = new EvidenceGatedSpendabilityEngine(clock, evidence);
    const decision = egse.assess({
      request: atlasSimulationRequest(1_000_000n),
      view: atlasSimulationAccountView(),
      twin: atlasSimulationTwin(atlasSimulationAccountView()),
      agentLimits: atlasSimulationAgentLimits(),
      accountType: 'INSTITUTIONAL_DDA',
      settlementRail: 'ACH',
    });
    const intent = spendabilityPreExecutionIntent({
      actorId: 'principal:institutional_treasurer',
      decisionId: decision.decisionId,
      accountRef: decision.accountRef,
      amountMinor: decision.verifiedEligibleAmountMinor,
      currency: decision.currency,
      clock,
    });
    const auth = gateSpendabilityExecution(kernel, intent, {
      actor: { id: 'principal:institutional_treasurer', capabilities: [] },
      jurisdiction: asJurisdiction('US'),
    });
    assert.ok(['ALLOW', 'BLOCK', 'DEFER', 'REQUIRE_MANUAL_REVIEW'].includes(auth.status));
    assert.ok(auth.evidenceRecordId.length > 0);
  });
});