/**
 * SFF3-014 acceptance — ATLAS settlement exception, recovery, and finality controls.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import {
  ATLAS_SETTLEMENT_RESILIENCE_POSTURE,
  createAtlasSettlementResilienceService,
  runAtlasSettlementChaosSuite,
  settlementDraftFromPayment,
} from '../packages/payments/src/atlas/settlement-resilience/index.ts';

const NOW = '2026-11-28T17:00:00.000Z';
const NOW_UTC = asUtcInstant(NOW);

describe('SFF3-014 acceptance — ATLAS settlement exception recovery', () => {
  it('1. production and live regulated connectivity remain disabled', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(ATLAS_SETTLEMENT_RESILIENCE_POSTURE.productionActive, false);
    assert.equal(ATLAS_SETTLEMENT_RESILIENCE_POSTURE.liveConnectivityEnabled, false);
    assert.equal(ATLAS_SETTLEMENT_RESILIENCE_POSTURE.universalExternalRollback, false);
    assert.equal(ATLAS_SETTLEMENT_RESILIENCE_POSTURE.silentHistoryRewrite, false);
  });

  it('2. uncertain external payments remain in explicit exception states with audit path', async () => {
    const clock = new FrozenClock(NOW_UTC);
    const vault = new EvidenceVault(clock);
    const svc = createAtlasSettlementResilienceService({
      clock,
      vault,
      paymentPorts: {
        submit: async () => ({
          kind: 'AMBIGUOUS',
          safeErrorCode: 'TIMEOUT',
          safeErrorMessage: 'lost',
          providerOperationRef: 'p_ref',
        }),
        query: async () => ({ kind: 'CONFIRMED', providerOperationRef: 'p_ref' }),
      },
    });
    const draft = {
      paymentId: 'pay_acc',
      providerId: 'rail_a',
      amountMinor: '12000',
      currency: 'USD',
      beneficiary: 'ben',
      destination: 'dest',
    };
    const prepared = await svc.paymentRecovery.prepare(draft, NOW);
    const unknown = await svc.paymentRecovery.submitPrepared(prepared, () => NOW);
    const ex = await svc.detectException(
      settlementDraftFromPayment(draft, unknown, {
        exceptionId: 'exc_acc',
        failureClassification: 'UNKNOWN_PROVIDER_RESULT',
        lastConfirmedState: unknown.state,
        reservationId: 'res_acc',
        now: NOW,
      }),
    );
    assert.notEqual(ex.recoveryState, 'RESOLVED');
    assert.ok(ex.evidenceReferences.length > 0);
    assert.ok(ex.recoveryHistory.length > 0);
    const release = await svc.releaseReservationIfAllowed(ex.exceptionId);
    assert.equal(release.released, false);
  });

  it('3. recovery actions require authority for compensation posting', () => {
    const clock = new FrozenClock(NOW_UTC);
    const vault = new EvidenceVault(clock);
    const svc = createAtlasSettlementResilienceService({
      clock,
      vault,
      paymentPorts: {
        submit: async () => ({
          kind: 'REJECTED_FINAL',
          safeErrorCode: 'X',
          safeErrorMessage: 'y',
          providerOperationRef: null,
        }),
        query: async () => ({ kind: 'NOT_FOUND' }),
      },
    });
    assert.throws(() =>
      svc.planCompensationFor({
        exceptionId: 'exc_comp',
        originalJournalId: 'j_1',
        reason: 'reconcile',
        authority: null as never,
      }),
    );
  });

  it('4. chaos regression passes without duplicate financial execution', async () => {
    const report = await runAtlasSettlementChaosSuite();
    assert.equal(report.allPassed, true);
    const dup = report.scenarios.find((row) => row.name === 'duplicate_callback');
    assert.ok(dup?.passed);
  });

  it('5. ops console exposes unresolved exposure and recommendations', async () => {
    const clock = new FrozenClock(NOW_UTC);
    const vault = new EvidenceVault(clock);
    const svc = createAtlasSettlementResilienceService({
      clock,
      vault,
      paymentPorts: {
        submit: async () => ({
          kind: 'AMBIGUOUS',
          safeErrorCode: 'T',
          safeErrorMessage: 't',
          providerOperationRef: 'r',
        }),
        query: async () => ({ kind: 'NOT_FOUND' }),
      },
    });
    const draft = {
      paymentId: 'pay_console',
      providerId: 'rail_b',
      amountMinor: '3300',
      currency: 'EUR',
      beneficiary: 'ben',
      destination: 'dest',
    };
    const prepared = await svc.paymentRecovery.prepare(draft, NOW);
    await svc.detectException(
      settlementDraftFromPayment(draft, prepared, {
        exceptionId: 'exc_console',
        failureClassification: 'NETWORK_PARTITION',
        lastConfirmedState: 'PREPARED',
        reservationId: 'res_c',
        now: NOW,
        rail: 'SEPA',
      }),
    );
    const console = await svc.opsConsole();
    assert.equal(console.unresolvedCount, 1);
    assert.equal(console.exposureByCurrency.EUR, '3300');
    assert.ok(console.recommendedActions.exc_console);
    assert.ok(console.approvalRequirements.exc_console);
  });
});