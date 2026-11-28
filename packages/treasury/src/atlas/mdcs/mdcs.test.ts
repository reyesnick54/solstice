import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../../../../config/src/clock.ts';
import { addMs } from '../../../../config/src/clock.ts';
import { ENVIRONMENT } from '../../../../config/src/flags.ts';
import { EvidenceVault } from '../../../../evidence/src/vault.ts';
import { AuthorityIssuer } from '../../../../permissions/src/execution-authority.ts';
import { Money } from '../../../../money/src/money.ts';
import { asSpendabilityReservationId } from '../ids.ts';
import { validateSettlementDependencyGraph } from './dependency-graph.ts';
import { institutionalSameCurrencyPayment, crossCurrencyFxPayment } from './fixtures.ts';
import { buildSettlementInstruction } from './builder.ts';
import { AtlasMultiDomainConditionalSettlementEngine } from './coordinator.ts';
import { legMayResubmit } from './recovery.ts';
import { defaultSimulationLegPorts } from './leg-ports.ts';
import { runMdcsSimulationSuite } from './simulator.ts';
import { ATLAS_MDCS_SIM_NOW, baselinePredicateContext } from './fixtures.ts';
import { SpendabilityReservationCoordinator } from '../reservation.ts';

function mdcsEngine(clock = new FrozenClock(ATLAS_MDCS_SIM_NOW)) {
  const evidence = new EvidenceVault(clock);
  const reservations = new SpendabilityReservationCoordinator();
  return {
    clock,
    evidence,
    engine: new AtlasMultiDomainConditionalSettlementEngine({
      clock,
      evidence,
      reservations,
      legPorts: defaultSimulationLegPorts(clock),
    }),
    issuer: new AuthorityIssuer('mdcs-unit-secret'),
  };
}

function auth(issuer: AuthorityIssuer, clock: FrozenClock, intentRef: string, accountRef: string) {
  const now = clock.now();
  return issuer.issue({
    authorityId: 'auth_unit',
    intentId: intentRef,
    actionType: 'ATLAS_MDCS_SETTLEMENT',
    accountId: accountRef,
    idempotencyKey: 'idem_auth_unit',
    amount: Money.fromMinorUnits(1_000_000n, 'USD'),
    issuedAt: now,
    expiresAt: addMs(now, 900_000),
  });
}

describe('ATLAS MDCS (SFF3-011)', () => {
  it('remains simulation-only', () => {
    assert.equal(ENVIRONMENT, 'simulation');
  });

  it('rejects circular settlement dependencies', () => {
    const base = institutionalSameCurrencyPayment('cycle');
    const leg1 = {
      legId: 'asleg_cycle_1' as const,
      settlementId: 'aset_cycle' as const,
      kind: 'FX_CONVERSION' as const,
      enabled: true,
      sourceAmount: base.principalAmount,
      destinationAmount: null,
      institutionId: 'inst:sim-bank-north',
      accountRef: 'pacct:a',
      counterpartyRef: 'cp:a',
      prerequisiteLegIds: Object.freeze(['asleg_cycle_2' as const]),
      requiredFinality: 'RECONCILED_SETTLEMENT' as const,
      requiredPredicates: Object.freeze([]),
      authorityRequired: true,
      atomicExecutionSupported: false,
      lifecycleState: 'CREATED' as const,
      finality: null,
      submissionRef: null,
      submissionAttemptCount: 0,
      lastSubmissionAt: null,
      compensationLegId: null,
      idempotencyKey: 'idem_leg_1',
    };
    const leg2 = Object.freeze({ ...leg1, legId: 'asleg_cycle_2' as const, prerequisiteLegIds: Object.freeze(['asleg_cycle_1' as const]), idempotencyKey: 'idem_leg_2' });
    const result = validateSettlementDependencyGraph([leg1, leg2] as unknown as readonly import('./types.ts').SettlementLeg[], Object.freeze([]));
    assert.equal(result.valid, false);
  });

  it('prevents concurrent reservation overspend', async () => {
    const { clock, engine, issuer } = mdcsEngine();
    const built = buildSettlementInstruction(institutionalSameCurrencyPayment('overspend'));
    const registered = engine.register(built);
    engine.validate(registered.instruction.settlementId);
    const authorityToken = auth(issuer, clock, built.originalActionIntentRef, built.sourceAccountRef);
    engine.authorize(registered.instruction.settlementId, authorityToken, ['ev_auth']);
    const reserve = await engine.reserveFunds(registered.instruction.settlementId, {
      reservationId: asSpendabilityReservationId('sres_a'),
      accountRef: built.sourceAccountRef,
      currency: 'USD',
      amountMinor: 4_000_000n,
      verifiedAvailableMinor: 5_000_000n,
      authority: authorityToken,
      expiresAt: built.executionDeadline,
    });
    assert.ok(!('error' in reserve));
    const built2 = buildSettlementInstruction({
      ...institutionalSameCurrencyPayment('overspend2'),
      idempotencyKey: 'idem_overspend2',
      correlationId: 'corr_overspend2',
    });
    const reg2 = engine.register(built2);
    engine.validate(reg2.instruction.settlementId);
    engine.authorize(reg2.instruction.settlementId, authorityToken, ['ev_auth']);
    const fail = await engine.reserveFunds(reg2.instruction.settlementId, {
      reservationId: asSpendabilityReservationId('sres_b'),
      accountRef: built2.sourceAccountRef,
      currency: 'USD',
      amountMinor: 4_000_000n,
      verifiedAvailableMinor: 5_000_000n,
      authority: authorityToken,
      expiresAt: built2.executionDeadline,
    });
    assert.ok('error' in fail);
  });

  it('distinguishes partial settlement from finalized', async () => {
    const { clock, evidence } = mdcsEngine();
    const reports = await runMdcsSimulationSuite(clock, evidence);
    const partial = reports.find((r) => r.scenarioId === 'E');
    const complete = reports.find((r) => r.scenarioId === 'A');
    assert.ok(partial);
    assert.ok(complete);
    assert.equal(partial!.lifecycleState, 'PARTIALLY_SETTLED');
    assert.equal(complete!.lifecycleState, 'FINALIZED');
  });

  it('does not blindly resubmit after unknown provider outcome', async () => {
    const { clock, evidence } = mdcsEngine();
    const reports = await runMdcsSimulationSuite(clock, evidence);
    const f = reports.find((r) => r.scenarioId === 'F');
    assert.ok(f);
    assert.equal(f!.lifecycleState, 'PENDING_FINALITY');
  });

  it('runs cross-currency workflow with dependent legs', async () => {
    const { clock, engine, issuer, evidence } = mdcsEngine();
    const built = buildSettlementInstruction(crossCurrencyFxPayment('fx_flow'));
    const reg = engine.register(built);
    engine.validate(reg.instruction.settlementId);
    const authorityToken = auth(issuer, clock, built.originalActionIntentRef, built.sourceAccountRef);
    engine.authorize(reg.instruction.settlementId, authorityToken, ['ev_auth']);
    await engine.reserveFunds(reg.instruction.settlementId, {
      reservationId: asSpendabilityReservationId('sres_fx'),
      accountRef: built.sourceAccountRef,
      currency: 'USD',
      amountMinor: built.principalAmount.amountMinor,
      verifiedAvailableMinor: 50_000_000n,
      authority: authorityToken,
      expiresAt: built.executionDeadline,
    });
    engine.evaluatePredicates(reg.instruction.settlementId, baselinePredicateContext());
    const executed = await engine.executeSettlementWorkflow(reg.instruction.settlementId);
    assert.ok(!('error' in executed));
    assert.equal(executed.instruction.legs.length, 2);
    assert.ok(evidence.list().some((row) => row.kind === 'ATLAS_MDCS_SETTLEMENT'));
  });

  it('blocks resubmit when submission outcome is unknown', () => {
    const built = buildSettlementInstruction(institutionalSameCurrencyPayment('unknown'));
    const leg = built.legs[0]!;
    const unknownLeg = Object.freeze({
      ...leg,
      submissionRef: 'sub_unknown',
      submissionAttemptCount: 1,
      finality: Object.freeze({
        stage: 'REQUEST_ACCEPTED' as const,
        observedAt: ATLAS_MDCS_SIM_NOW,
        providerRef: 'sub_unknown',
        reversible: true,
      }),
    });
    const instruction = Object.freeze({ ...built, legs: Object.freeze([unknownLeg]) });
    assert.equal(legMayResubmit(instruction, leg.legId), false);
  });
});