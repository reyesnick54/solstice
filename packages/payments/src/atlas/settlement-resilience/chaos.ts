/**
 * Deterministic chaos harness for ATLAS settlement resilience (SFF3-014).
 */

import { FrozenClock } from '../../../../config/src/clock.ts';
import { asUtcInstant } from '../../../../domain/src/time.ts';
import { EvidenceVault } from '../../../../evidence/src/vault.ts';
import { QUERY_REQUIRED_BEFORE_RETRY, type CrashPoint } from '../../../../events/src/operation/index.ts';
import { paymentCallbackDigest } from '../../operation-recovery.ts';

import { createAtlasSettlementResilienceService, settlementDraftFromPayment } from './service.ts';

const NOW = '2026-11-28T15:00:00.000Z';
const NOW_UTC = asUtcInstant(NOW);

export type ChaosScenarioResult = {
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
};

export type ChaosSuiteReport = {
  readonly allPassed: boolean;
  readonly scenarios: readonly ChaosScenarioResult[];
};

function basePorts(overrides?: Partial<{
  submit: () => Promise<{ kind: 'AMBIGUOUS'; safeErrorCode: string; safeErrorMessage: string; providerOperationRef: string }>;
  query: () => Promise<{ kind: 'CONFIRMED'; providerOperationRef: string } | { kind: 'NOT_FOUND' }>;
}>) {
  return {
    submit:
      overrides?.submit ??
      (async () => ({
        kind: 'AMBIGUOUS' as const,
        safeErrorCode: 'TIMEOUT',
        safeErrorMessage: 'lost ack',
        providerOperationRef: 'rail_ref_1',
      })),
    query:
      overrides?.query ??
      (async () => ({
        kind: 'CONFIRMED' as const,
        providerOperationRef: 'rail_ref_1',
      })),
  };
}

async function runScenario(name: string, fn: () => Promise<void>): Promise<ChaosScenarioResult> {
  try {
    await fn();
    return Object.freeze({ name, passed: true, detail: 'ok' });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return Object.freeze({ name, passed: false, detail: message });
  }
}

export async function runAtlasSettlementChaosSuite(): Promise<ChaosSuiteReport> {
  const scenarios: ChaosScenarioResult[] = [];

  scenarios.push(
    await runScenario('reservation_protected_while_exception_open', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      const draft = {
        paymentId: 'pay_crash_res',
        providerId: 'rail_a',
        amountMinor: '5000',
        currency: 'USD',
        beneficiary: 'ben',
        destination: 'dest',
      };
      const prepared = await svc.paymentRecovery.prepare(draft, NOW);
      assert_STATE(prepared.state, 'PREPARED');
      const exception = await svc.detectException(
        settlementDraftFromPayment(draft, prepared, {
          exceptionId: 'exc_res',
          failureClassification: 'PROVIDER_TIMEOUT',
          lastConfirmedState: 'RESERVED',
          reservationId: 'res_1',
          now: NOW,
          uncertainExternal: true,
        }),
      );
      const release = await svc.releaseReservationIfAllowed(exception.exceptionId);
      if (release.released) {
        throw new Error('reservation released prematurely');
      }
    }),
  );

  scenarios.push(
    await runScenario('service_crash_after_reservation', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      const draft = {
        paymentId: 'pay_crash_after_res_commit',
        providerId: 'rail_a',
        amountMinor: '5100',
        currency: 'USD',
        beneficiary: 'ben',
        destination: 'dest',
      };
      try {
        await svc.paymentRecovery.prepare(draft, NOW, 'AFTER_PREPARED_COMMIT' satisfies CrashPoint);
        throw new Error('expected simulated crash');
      } catch (error) {
        if (!(error instanceof Error) || !error.message.startsWith('SIMULATED_CRASH:')) {
          throw error;
        }
      }
    }),
  );

  scenarios.push(
    await runScenario('service_crash_after_external_submission', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      const draft = {
        paymentId: 'pay_crash_sub',
        providerId: 'rail_a',
        amountMinor: '9000',
        currency: 'USD',
        beneficiary: 'ben',
        destination: 'dest',
      };
      const prepared = await svc.paymentRecovery.prepare(draft, NOW);
      const submitted = await svc.paymentRecovery.submitPrepared(prepared, () => NOW, 'AFTER_PROVIDER_SUCCESS_BEFORE_RESULT');
      if (submitted.state !== 'SUBMISSION_UNKNOWN') {
        throw new Error(`expected SUBMISSION_UNKNOWN got ${submitted.state}`);
      }
    }),
  );

  scenarios.push(
    await runScenario('lost_provider_acknowledgement', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      const draft = {
        paymentId: 'pay_lost_ack',
        providerId: 'rail_a',
        amountMinor: '1000',
        currency: 'USD',
        beneficiary: 'ben',
        destination: 'dest',
      };
      const prepared = await svc.paymentRecovery.prepare(draft, NOW);
      const unknown = await svc.paymentRecovery.submitPrepared(prepared, () => NOW);
      await svc.detectException(
        settlementDraftFromPayment(draft, unknown, {
          exceptionId: 'exc_lost',
          failureClassification: 'UNKNOWN_PROVIDER_RESULT',
          lastConfirmedState: 'SUBMISSION_UNKNOWN',
          reservationId: 'res_2',
          now: NOW,
        }),
      );
      await svc.investigate('exc_lost');
      await assert.rejectsBlindRetry(svc, 'exc_lost');
      await svc.queryBeforeRetry('exc_lost');
    }),
  );

  scenarios.push(
    await runScenario('duplicate_callback', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      const draft = {
        paymentId: 'pay_dup_cb',
        providerId: 'rail_a',
        amountMinor: '2000',
        currency: 'USD',
        beneficiary: 'ben',
        destination: 'dest',
      };
      const prepared = await svc.paymentRecovery.prepare(draft, NOW);
      const observation = {
        providerId: 'rail_a',
        providerEventId: 'evt_dup',
        payloadDigest: paymentCallbackDigest('pay_dup_cb', 'evt_dup', 'SETTLED'),
        businessReference: 'pay_dup_cb',
        observedState: 'CONFIRMED' as const,
        authoritative: true,
      };
      const first = svc.paymentRecovery.applyProviderCallback(prepared, observation, NOW);
      const second = svc.paymentRecovery.applyProviderCallback(first.record, observation, NOW);
      if (!second.duplicate) {
        throw new Error('duplicate callback not deduplicated');
      }
      if (svc.paymentRecovery.duplicatePaymentCreated()) {
        throw new Error('duplicate financial execution');
      }
    }),
  );

  scenarios.push(
    await runScenario('out_of_order_callback', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      const draft = {
        paymentId: 'pay_oob',
        providerId: 'rail_a',
        amountMinor: '2100',
        currency: 'USD',
        beneficiary: 'ben',
        destination: 'dest',
      };
      const prepared = await svc.paymentRecovery.prepare(draft, NOW);
      const pending = svc.paymentRecovery.applyProviderCallback(
        prepared,
        {
          providerId: 'rail_a',
          providerEventId: 'evt_p',
          payloadDigest: paymentCallbackDigest('pay_oob', 'evt_p', 'PENDING'),
          businessReference: 'pay_oob',
          observedState: 'DISPATCHING',
          authoritative: false,
        },
        NOW,
      );
      const settled = svc.paymentRecovery.applyProviderCallback(
        pending.record,
        {
          providerId: 'rail_a',
          providerEventId: 'evt_s',
          payloadDigest: paymentCallbackDigest('pay_oob', 'evt_s', 'SETTLED'),
          businessReference: 'pay_oob',
          observedState: 'CONFIRMED',
          authoritative: true,
        },
        NOW,
      );
      if (settled.record.state !== 'CONFIRMED') {
        throw new Error('out-of-order callback failed to converge');
      }
    }),
  );

  scenarios.push(
    await runScenario('postgresql_restart_surrogate', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc1 = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      const draft = {
        paymentId: 'pay_pg',
        providerId: 'rail_a',
        amountMinor: '3000',
        currency: 'USD',
        beneficiary: 'ben',
        destination: 'dest',
      };
      const prepared = await svc1.paymentRecovery.prepare(draft, NOW);
      await svc1.detectException(
        settlementDraftFromPayment(draft, prepared, {
          exceptionId: 'exc_pg',
          failureClassification: 'INSTITUTIONAL_OUTAGE',
          lastConfirmedState: 'PREPARED',
          reservationId: 'res_pg',
          now: NOW,
        }),
      );
      const svc2 = createAtlasSettlementResilienceService({
        clock,
        vault,
        paymentPorts: basePorts(),
        exceptionStore: svc1.store,
        operationStore: svc1.operationStore,
      });
      const row = await svc2.store.get('exc_pg');
      if (!row) {
        throw new Error('state lost on restart surrogate');
      }
    }),
  );

  scenarios.push(
    await runScenario('temporary_external_network_outage', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({
        clock,
        vault,
        paymentPorts: basePorts({
          submit: async () => ({
            kind: 'AMBIGUOUS',
            safeErrorCode: 'NETWORK',
            safeErrorMessage: 'partition',
            providerOperationRef: 'rail_net',
          }),
          query: async () => ({ kind: 'NOT_FOUND' }),
        }),
      });
      const draft = {
        paymentId: 'pay_net',
        providerId: 'rail_a',
        amountMinor: '4000',
        currency: 'USD',
        beneficiary: 'ben',
        destination: 'dest',
      };
      const prepared = await svc.paymentRecovery.prepare(draft, NOW);
      await svc.detectException(
        settlementDraftFromPayment(draft, prepared, {
          exceptionId: 'exc_net',
          failureClassification: 'NETWORK_PARTITION',
          lastConfirmedState: 'DISPATCHING',
          reservationId: 'res_net',
          now: NOW,
        }),
      );
      const release = await svc.releaseReservationIfAllowed('exc_net');
      if (release.released) {
        throw new Error('network partition must hold reservation');
      }
    }),
  );

  scenarios.push(
    await runScenario('stale_financial_evidence', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      const draft = {
        paymentId: 'pay_stale',
        providerId: 'rail_a',
        amountMinor: '100',
        currency: 'USD',
        beneficiary: 'ben',
        destination: 'dest',
      };
      const prepared = await svc.paymentRecovery.prepare(draft, NOW);
      const unknown = await svc.paymentRecovery.submitPrepared(prepared, () => NOW);
      await svc.detectException(
        settlementDraftFromPayment(draft, unknown, {
          exceptionId: 'exc_stale',
          failureClassification: 'CONFLICTING_SETTLEMENT_EVIDENCE',
          lastConfirmedState: 'RECONCILIATION_REQUIRED',
          reservationId: 'res_stale',
          now: NOW,
          rail: 'WIRE',
        }),
      );
      await assert.rejectsBlindRetry(svc, 'exc_stale');
    }),
  );

  scenarios.push(
    await runScenario('revoked_agent_mandate_blocks_recovery', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      await assert.rejects(
        () => svc.approveAndRecover('missing', false),
        (error: Error) => error.message.includes('authority'),
      );
    }),
  );

  scenarios.push(
    await runScenario('partial_multi_leg_settlement', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      const ex = await svc.detectException({
        exceptionId: 'exc_partial',
        settlementInstruction: Object.freeze({
          instructionId: 'ins_partial',
          operationId: 'op_partial',
          idempotencyKey: 'idem_partial',
          institutionId: 'inst',
          providerId: 'rail_a',
          settlementRail: 'ACH',
          currency: 'USD',
          amountMinor: '10000',
        }),
        affectedLegs: Object.freeze([
          Object.freeze({
            legIndex: 0,
            legId: 'leg_0',
            direction: 'DEBIT',
            amountMinor: '10000',
            currency: 'USD',
            rail: 'ACH',
            lastConfirmedState: 'SETTLED',
          }),
          Object.freeze({
            legIndex: 1,
            legId: 'leg_1',
            direction: 'CREDIT',
            amountMinor: '5000',
            currency: 'USD',
            rail: 'ACH',
            lastConfirmedState: 'PENDING',
          }),
        ]),
        financialExposure: Object.freeze([
          Object.freeze({ currency: 'USD', amountMinor: '5000', reservationHeld: true, uncertainExternal: true }),
        ]),
        lastConfirmedState: 'PARTIALLY_SETTLED',
        failureClassification: 'PARTIAL_SETTLEMENT',
        reservationId: 'res_partial',
        now: NOW,
      });
      if (!ex.compensationEligible) {
        throw new Error('partial settlement must require compensation path');
      }
    }),
  );

  scenarios.push(
    await runScenario('external_chain_finality_change', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      const ex = await svc.detectException({
        exceptionId: 'exc_reorg',
        settlementInstruction: Object.freeze({
          instructionId: 'ins_reorg',
          operationId: 'op_reorg',
          idempotencyKey: 'idem_reorg',
          institutionId: 'inst',
          providerId: 'chain',
          settlementRail: 'CHAIN_NATIVE',
          currency: 'SUNREY',
          amountMinor: '1',
        }),
        affectedLegs: Object.freeze([]),
        financialExposure: Object.freeze([
          Object.freeze({ currency: 'SUNREY', amountMinor: '1', reservationHeld: true, uncertainExternal: true }),
        ]),
        lastConfirmedState: 'CHAIN_LEG_FINALIZED',
        failureClassification: 'EXTERNAL_CHAIN_REORGANIZATION',
        reservationId: 'res_reorg',
        now: NOW,
      });
      if (ex.retryEligible) {
        throw new Error('chain reorg must not auto-retry');
      }
    }),
  );

  scenarios.push(
    await runScenario('reconciliation_worker_failure', async () => {
      const clock = new FrozenClock(NOW_UTC);
      const vault = new EvidenceVault(clock);
      const svc = createAtlasSettlementResilienceService({ clock, vault, paymentPorts: basePorts() });
      const draft = {
        paymentId: 'pay_recon',
        providerId: 'rail_a',
        amountMinor: '7000',
        currency: 'USD',
        beneficiary: 'ben',
        destination: 'dest',
      };
      const prepared = await svc.paymentRecovery.prepare(draft, NOW);
      await svc.detectException(
        settlementDraftFromPayment(draft, prepared, {
          exceptionId: 'exc_recon',
          failureClassification: 'RECONCILIATION_MISMATCH',
          lastConfirmedState: 'RECONCILIATION_REQUIRED',
          reservationId: 'res_recon',
          now: NOW,
        }),
      );
      const lease1 = await svc.store.claimLease({
        exceptionId: 'exc_recon',
        workerId: 'worker_a',
        now: NOW,
        leaseMs: 60_000,
      });
      const lease2 = await svc.store.claimLease({
        exceptionId: 'exc_recon',
        workerId: 'worker_b',
        now: NOW,
        leaseMs: 60_000,
      });
      if (lease1 !== 'acquired' || lease2 !== 'held') {
        throw new Error('concurrent reconciliation workers must not both own lease');
      }
    }),
  );

  const allPassed = scenarios.every((row) => row.passed);
  return Object.freeze({ allPassed, scenarios });
}

function assert_STATE(actual: string, expected: string): void {
  if (actual !== expected) {
    throw new Error(`expected state ${expected} got ${actual}`);
  }
}

const assert = {
  async rejectsBlindRetry(svc: ReturnType<typeof createAtlasSettlementResilienceService>, exceptionId: string) {
    await svc.investigate(exceptionId);
    try {
      await svc.safeRetry(exceptionId, 'worker_1');
      throw new Error('blind retry should be forbidden');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== QUERY_REQUIRED_BEFORE_RETRY) {
        if (error instanceof Error && error.message === 'blind retry should be forbidden') {
          throw error;
        }
      }
    }
  },
  async rejects(fn: () => Promise<unknown>, predicate: (error: Error) => boolean) {
    try {
      await fn();
      throw new Error('expected rejection');
    } catch (error) {
      if (error instanceof Error && error.message === 'expected rejection') {
        throw error;
      }
      if (!(error instanceof Error) || !predicate(error)) {
        throw error;
      }
    }
  },
};