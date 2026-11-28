import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../../../../config/src/clock.ts';
import { asUtcInstant } from '../../../../domain/src/time.ts';
import { ATLAS_LIVE_CONNECTIVITY_ENABLED, ATLAS_PRODUCTION_ACTIVE } from '../../../../sunrey-chain/src/atlas/types.ts';
import { ENVIRONMENT } from '../../../../config/src/flags.ts';
import { EvidenceVault } from '../../../../evidence/src/vault.ts';
import { QUERY_REQUIRED_BEFORE_RETRY } from '../../../../events/src/operation/index.ts';

import { runAtlasSettlementChaosSuite } from './chaos.ts';
import { DEFAULT_ESCALATION_THRESHOLDS, evaluateEscalation } from './escalation.ts';
import { mayReleaseReservation } from './reservation-rules.ts';
import { assertRecoveryTransition } from './taxonomy.ts';
import { createAtlasSettlementResilienceService, settlementDraftFromPayment } from './service.ts';
import { openSettlementException } from './workflow.ts';

const NOW = '2026-11-28T16:00:00.000Z';
const NOW_UTC = asUtcInstant(NOW);

describe('SFF3-014 ATLAS settlement resilience', () => {
  it('keeps simulation posture', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(ATLAS_PRODUCTION_ACTIVE, false);
    assert.equal(ATLAS_LIVE_CONNECTIVITY_ENABLED, false);
  });

  it('models settlement exception fields', () => {
    const ex = openSettlementException({
      exceptionId: 'exc_model',
      settlementInstruction: Object.freeze({
        instructionId: 'ins_1',
        operationId: 'op_1',
        idempotencyKey: 'idem_1',
        institutionId: 'inst_1',
        providerId: 'prov',
        settlementRail: 'ACH',
        currency: 'USD',
        amountMinor: '2500',
      }),
      affectedLegs: Object.freeze([
        Object.freeze({
          legIndex: 0,
          legId: 'leg0',
          direction: 'DEBIT',
          amountMinor: '2500',
          currency: 'USD',
          rail: 'ACH',
          lastConfirmedState: 'PREPARED',
        }),
      ]),
      financialExposure: Object.freeze([
        Object.freeze({ currency: 'USD', amountMinor: '2500', reservationHeld: true, uncertainExternal: true }),
      ]),
      lastConfirmedState: 'SUBMISSION_UNKNOWN',
      failureClassification: 'UNKNOWN_PROVIDER_RESULT',
      now: NOW,
    });
    assert.equal(ex.recoveryState, 'EXCEPTION_DETECTED');
    assert.equal(ex.retryEligible, true);
    assert.ok(ex.requiredApprovals.length > 0);
  });

  it('enforces recovery state machine', () => {
    assert.doesNotThrow(() => assertRecoveryTransition('EXCEPTION_DETECTED', 'INVESTIGATION_PENDING'));
    assert.throws(() => assertRecoveryTransition('RESOLVED', 'INVESTIGATION_PENDING'));
  });

  it('blocks premature reservation release', () => {
    const decision = mayReleaseReservation({
      recoveryState: 'STATUS_QUERY_PENDING',
      failureClassification: 'UNKNOWN_PROVIDER_RESULT',
      uncertainExternal: true,
      externalResultConfirmed: false,
    });
    assert.equal(decision.allowed, false);
  });

  it('requires provider query before blind retry', async () => {
    const clock = new FrozenClock(NOW_UTC);
    const vault = new EvidenceVault(clock);
    const svc = createAtlasSettlementResilienceService({
      clock,
      vault,
      paymentPorts: {
        submit: async () => ({
          kind: 'AMBIGUOUS',
          safeErrorCode: 'TIMEOUT',
          safeErrorMessage: 'timeout',
          providerOperationRef: 'ref',
        }),
        query: async () => ({ kind: 'CONFIRMED', providerOperationRef: 'ref' }),
      },
    });
    const draft = {
      paymentId: 'pay_unit',
      providerId: 'rail_a',
      amountMinor: '999',
      currency: 'USD',
      beneficiary: 'b',
      destination: 'd',
    };
    const prepared = await svc.paymentRecovery.prepare(draft, NOW);
    const unknown = await svc.paymentRecovery.submitPrepared(prepared, () => NOW);
    const detected = await svc.detectException(
      settlementDraftFromPayment(draft, unknown, {
        exceptionId: 'exc_unit',
        failureClassification: 'PROVIDER_TIMEOUT',
        lastConfirmedState: unknown.state,
        reservationId: 'res_unit',
        now: NOW,
      }),
    );
    await svc.investigate(detected.exceptionId);
    await assert.rejects(
      () => svc.safeRetry(detected.exceptionId, 'worker_1'),
      (error: Error) => error.message === QUERY_REQUIRED_BEFORE_RETRY,
    );
    const queried = await svc.queryBeforeRetry(detected.exceptionId);
    assert.equal(queried.recoveryState, 'EXTERNAL_RESULT_CONFIRMED');
  });

  it('escalates aged exceptions', () => {
    const ex = openSettlementException({
      exceptionId: 'exc_old',
      settlementInstruction: Object.freeze({
        instructionId: 'ins',
        operationId: 'op',
        idempotencyKey: 'idem',
        institutionId: 'inst',
        providerId: 'prov',
        settlementRail: 'ACH',
        currency: 'USD',
        amountMinor: '50000000',
      }),
      affectedLegs: Object.freeze([]),
      financialExposure: Object.freeze([
        Object.freeze({ currency: 'USD', amountMinor: '50000000', reservationHeld: true, uncertainExternal: false }),
      ]),
      lastConfirmedState: 'HUNG',
      failureClassification: 'INSTITUTIONAL_OUTAGE',
      now: '2026-11-20T00:00:00.000Z',
    });
    assert.equal(evaluateEscalation(ex, NOW, DEFAULT_ESCALATION_THRESHOLDS), 'EXECUTIVE');
  });

  it('runs chaos suite', async () => {
    const report = await runAtlasSettlementChaosSuite();
    assert.equal(report.allPassed, true, report.scenarios.filter((s) => !s.passed).map((s) => `${s.name}: ${s.detail}`).join('; '));
  });
});