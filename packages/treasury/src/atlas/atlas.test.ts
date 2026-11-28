import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../../../config/src/clock.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import { AuthorityIssuer } from '../../../permissions/src/execution-authority.ts';
import {
  ATLAS_EXPECTED_MAX_AGENT_ELIGIBLE,
  ATLAS_SIM_NOW,
  atlasSimulationAccountView,
  atlasSimulationAgentLimits,
  atlasSimulationRequest,
  atlasSimulationTwin,
} from './fixtures.ts';
import { EvidenceGatedSpendabilityEngine } from './engine.ts';
import { toHeliosPlanningFact } from './helios-read-port.ts';
import { reevaluateBeforeExecution } from './reevaluation.ts';
import { newSpendabilityReservationId, SpendabilityReservationCoordinator } from './reservation.ts';

function engine() {
  const clock = new FrozenClock(ATLAS_SIM_NOW);
  const evidence = new EvidenceVault(clock);
  const reservations = new SpendabilityReservationCoordinator();
  return {
    clock,
    evidence,
    reservations,
    egse: new EvidenceGatedSpendabilityEngine(clock, evidence, { reservations }),
  };
}

describe('ATLAS evidence-gated spendability (SFF3-009)', () => {
  it('caps agent eligibility at USD 25,000 in the simulation scenario', () => {
    const { egse } = engine();
    const view = atlasSimulationAccountView();
    const twin = atlasSimulationTwin(view);
    const decision = egse.assess({
      request: atlasSimulationRequest(10_000_000n),
      view,
      twin,
      agentLimits: atlasSimulationAgentLimits(),
      accountType: 'INSTITUTIONAL_DDA',
      settlementRail: 'ACH',
    });
    assert.equal(decision.status, 'PARTIALLY_APPROVED');
    assert.equal(decision.verifiedEligibleAmountMinor, ATLAS_EXPECTED_MAX_AGENT_ELIGIBLE);
    assert.ok(decision.evidenceRefs.includes(view.evidenceRef));
    assert.equal(egse.store.reconstruct(decision.decisionId)?.decisionHash, decision.decisionHash);
  });

  it('rejects stale evidence', () => {
    const { egse } = engine();
    const view = Object.freeze({
      ...atlasSimulationAccountView(),
      evidenceObservedAt: asUtcInstant('2026-11-28T10:00:00.000Z'),
    });
    const decision = egse.assess({
      request: atlasSimulationRequest(1_000_000n),
      view,
      twin: atlasSimulationTwin(view),
      agentLimits: atlasSimulationAgentLimits(),
      accountType: 'INSTITUTIONAL_DDA',
      settlementRail: 'ACH',
    });
    assert.equal(decision.status, 'REJECTED');
    assert.ok(decision.reasonCodes.includes('EVIDENCE_STALE'));
  });

  it('rejects revoked agent mandate', () => {
    const { egse } = engine();
    const view = atlasSimulationAccountView();
    const decision = egse.assess({
      request: atlasSimulationRequest(1_000_000n),
      view,
      twin: atlasSimulationTwin(view),
      agentLimits: Object.freeze({ ...atlasSimulationAgentLimits(), mandateRevoked: true }),
      accountType: 'INSTITUTIONAL_DDA',
      settlementRail: 'ACH',
    });
    assert.equal(decision.status, 'REJECTED');
    assert.ok(decision.reasonCodes.includes('AGENT_MANDATE_REVOKED'));
  });

  it('rejects conflicting balances when reconciliation breaks', () => {
    const { egse } = engine();
    const view = Object.freeze({
      ...atlasSimulationAccountView(),
      reconciliationStatus: 'BREAK' as const,
    });
    const decision = egse.assess({
      request: atlasSimulationRequest(1_000_000n),
      view,
      twin: atlasSimulationTwin(view),
      agentLimits: atlasSimulationAgentLimits(),
      accountType: 'INSTITUTIONAL_DDA',
      settlementRail: 'ACH',
    });
    assert.equal(decision.status, 'REJECTED');
    assert.ok(decision.reasonCodes.includes('RECONCILIATION_UNRESOLVED'));
  });

  it('does not let AI confidence scores override hard limits', () => {
    const { egse } = engine();
    const view = atlasSimulationAccountView();
    const decision = egse.assess({
      request: atlasSimulationRequest(10_000_000n),
      view,
      twin: atlasSimulationTwin(view),
      agentLimits: atlasSimulationAgentLimits(),
      accountType: 'INSTITUTIONAL_DDA',
      settlementRail: 'ACH',
      aiConfidenceEligibleMinor: 50_000_000n,
    });
    assert.equal(decision.verifiedEligibleAmountMinor, ATLAS_EXPECTED_MAX_AGENT_ELIGIBLE);
    assert.ok(decision.reasonCodes.includes('AI_CONFIDENCE_CANNOT_OVERRIDE'));
  });

  it('prevents concurrent reservations from overspending available funds', async () => {
    const { egse, reservations, clock } = engine();
    const view = atlasSimulationAccountView();
    const twin = atlasSimulationTwin(view);
    const issuer = new AuthorityIssuer('test-spendability-secret');
    const authority = issuer.issue({
      authorityId: 'auth_1',
      actionType: 'ATLAS_SPENDABILITY_PRE_EXECUTION',
      accountId: view.accountRef,
      intentId: 'intent_1',
      idempotencyKey: 'k1',
      amount: null,
      issuedAt: clock.now(),
      expiresAt: asUtcInstant('2026-11-28T14:00:00.000Z'),
    });

    const first = await reservations.tryAcquireAtomic({
      reservationId: newSpendabilityReservationId('a'),
      accountRef: view.accountRef,
      currency: view.currency,
      amountMinor: 4_000_000n,
      authority,
      now: clock.now(),
      expiresAt: asUtcInstant('2026-11-28T12:30:00.000Z'),
      verifiedAvailableMinor: view.verifiedAvailableMinor,
    });
    const second = await reservations.tryAcquireAtomic({
      reservationId: newSpendabilityReservationId('b'),
      accountRef: view.accountRef,
      currency: view.currency,
      amountMinor: 3_000_000n,
      authority,
      now: clock.now(),
      expiresAt: asUtcInstant('2026-11-28T12:30:00.000Z'),
      verifiedAvailableMinor: view.verifiedAvailableMinor,
    });
    assert.equal(first.outcome, 'ACQUIRED');
    assert.equal(second.outcome, 'ACQUIRED');

    const overshoot = await reservations.tryAcquireAtomic({
      reservationId: newSpendabilityReservationId('c'),
      accountRef: view.accountRef,
      currency: view.currency,
      amountMinor: 3_000_000n,
      authority,
      now: clock.now(),
      expiresAt: asUtcInstant('2026-11-28T12:30:00.000Z'),
      verifiedAvailableMinor: view.verifiedAvailableMinor,
    });
    assert.equal(overshoot.outcome, 'INSUFFICIENT');

    const reduced = egse.assess({
      request: atlasSimulationRequest(10_000_000n),
      view,
      twin,
      agentLimits: null,
      accountType: 'INSTITUTIONAL_DDA',
      settlementRail: 'ACH',
    });
    assert.ok(reduced.verifiedEligibleAmountMinor < view.verifiedAvailableMinor);
  });

  it('exposes read-only planning facts for Helios without mutation authority', () => {
    const { egse } = engine();
    const view = atlasSimulationAccountView();
    const decision = egse.assess({
      request: atlasSimulationRequest(1_000_000n),
      view,
      twin: atlasSimulationTwin(view),
      agentLimits: atlasSimulationAgentLimits(),
      accountType: 'INSTITUTIONAL_DDA',
      settlementRail: 'ACH',
    });
    const fact = toHeliosPlanningFact(decision);
    assert.ok(fact);
    assert.equal(fact?.heliosMayNotMutateFinancialState, true);
    assert.equal(fact?.readOnly, true);
  });

  it('reevaluates execution and rejects stale evidence at execution time', () => {
    const { egse } = engine();
    const view = atlasSimulationAccountView();
    const request = atlasSimulationRequest(1_000_000n);
    const decision = egse.assess({
      request,
      view,
      twin: atlasSimulationTwin(view),
      agentLimits: atlasSimulationAgentLimits(),
      accountType: 'INSTITUTIONAL_DDA',
      settlementRail: 'ACH',
    });
    const staleView = Object.freeze({
      ...view,
      evidenceObservedAt: asUtcInstant('2026-11-28T10:00:00.000Z'),
    });
    const reeval = reevaluateBeforeExecution({
      priorDecision: decision,
      request,
      view: staleView,
      agentLimits: atlasSimulationAgentLimits(),
      now: asUtcInstant('2026-11-28T12:05:00.000Z'),
      freshnessKey: {
        institutionId: request.institutionId,
        accountType: 'INSTITUTIONAL_DDA',
        economicActionType: request.economicActionType,
        settlementRail: 'ACH',
      },
      accountType: 'INSTITUTIONAL_DDA',
      counterpartyRef: request.counterpartyRef,
      quoteExpiresAt: null,
      policyVersion: decision.policyVersion,
      reservationStillValid: true,
    });
    assert.equal(reeval.outcome, 'REJECT');
  });
});