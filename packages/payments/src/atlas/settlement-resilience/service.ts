import type { Clock } from '../../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../../evidence/src/vault.ts';
import {
  QUERY_REQUIRED_BEFORE_RETRY,
  ReconciliationCoordinator,
  refuseBlindRetry,
  type OperationExecutionRecord,
  type OperationStore,
} from '../../../../events/src/operation/index.ts';
import {
  PaymentSideEffectRecovery,
  type PaymentRecoveryDraft,
  type PaymentProviderPorts,
} from '../../operation-recovery.ts';

import { compensationReadyForPosting, planCompensation } from './compensation-bridge.ts';
import { buildOpsConsoleSnapshot } from './console.ts';
import { AtlasSettlementEmergencyControls } from './emergency.ts';
import { bindSettlementCertificate, sealRecoveryTransition, sealSettlementException } from './evidence.ts';
import { SettlementEscalationAlerter } from './escalation.ts';
import { mayReleaseReservation } from './reservation-rules.ts';
import type { SettlementExceptionStore } from './store.ts';
import { InMemorySettlementExceptionStore } from './store.ts';
import type {
  CompensationExecutionIntent,
  SettlementException,
  SettlementExceptionDraft,
} from './types.ts';
import {
  beginInvestigation,
  beginRecoveryExecution,
  markApprovalPending,
  markCompensationRequired,
  markExternalResultConfirmed,
  openSettlementException,
  requestStatusQuery,
  resolveException,
} from './workflow.ts';

export type AtlasSettlementResilienceService = {
  readonly store: SettlementExceptionStore;
  readonly emergency: AtlasSettlementEmergencyControls;
  readonly paymentRecovery: PaymentSideEffectRecovery;
  readonly operationStore: OperationStore;
  detectException(draft: SettlementExceptionDraft): Promise<SettlementException>;
  investigate(exceptionId: string): Promise<SettlementException>;
  queryBeforeRetry(exceptionId: string): Promise<SettlementException>;
  safeRetry(exceptionId: string, workerId: string): Promise<SettlementException>;
  planCompensationFor(input: CompensationExecutionIntent): ReturnType<typeof planCompensation>;
  approveAndRecover(exceptionId: string, authorityVerified: boolean): Promise<SettlementException>;
  resolve(exceptionId: string): Promise<SettlementException>;
  releaseReservationIfAllowed(exceptionId: string): Promise<{ readonly released: boolean; readonly reason: string }>;
  opsConsole(): Promise<Awaited<ReturnType<typeof buildOpsConsoleSnapshot>>>;
};

export function createAtlasSettlementResilienceService(input: {
  readonly clock: Clock;
  readonly vault: EvidenceVault;
  readonly paymentPorts: PaymentProviderPorts;
  readonly exceptionStore?: SettlementExceptionStore;
  readonly operationStore?: OperationStore;
}): AtlasSettlementResilienceService {
  const paymentRecovery = new PaymentSideEffectRecovery(input.operationStore, input.paymentPorts);
  const store = input.exceptionStore ?? new InMemorySettlementExceptionStore();
  const emergency = new AtlasSettlementEmergencyControls();
  const alerter = new SettlementEscalationAlerter();

  async function enrichWithEvidence(exception: SettlementException): Promise<SettlementException> {
    const evidenceRef = sealSettlementException(input.vault, input.clock, exception);
    const certificate = bindSettlementCertificate({
      exceptionId: exception.exceptionId,
      capsuleCommitmentId: exception.settlementInstruction.instructionId,
      certificateDigest: evidenceRef.evidenceId,
      issuedAt: input.clock.now(),
    });
    const next = Object.freeze({
      ...exception,
      evidenceReferences: Object.freeze([...exception.evidenceReferences, evidenceRef]),
      settlementCertificateRef: certificate.objectId,
    });
    return store.put(next);
  }

  return Object.freeze({
    store,
    emergency,
    paymentRecovery,
    operationStore: paymentRecovery.store,

    async detectException(draft: SettlementExceptionDraft): Promise<SettlementException> {
      if (
        emergency.isPaused({
          institutionId: draft.settlementInstruction.institutionId,
          currency: draft.settlementInstruction.currency,
          providerId: draft.settlementInstruction.providerId,
          routeId: draft.settlementInstruction.settlementRail,
        })
      ) {
        throw new Error('settlement domain paused');
      }
      const opened = openSettlementException(draft);
      const investigating = beginInvestigation(opened, input.clock.now());
      const persisted = await enrichWithEvidence(investigating);
      alerter.ingest(persisted, input.clock.now());
      return persisted;
    },

    async investigate(exceptionId: string): Promise<SettlementException> {
      const row = await store.get(exceptionId);
      if (!row) {
        throw new Error('exception not found');
      }
      const next = requestStatusQuery(row, input.clock.now());
      return store.put(next);
    },

    async queryBeforeRetry(exceptionId: string): Promise<SettlementException> {
      const row = await store.get(exceptionId);
      if (!row) {
        throw new Error('exception not found');
      }
      const op = await paymentRecovery.store.get(row.settlementInstruction.operationId);
      if (!op) {
        throw new Error('linked operation not found');
      }
      const coordinator = new ReconciliationCoordinator(paymentRecovery.store);
      const queried = await coordinator.queryAndPropose(
        op,
        {
          query: async (record) => {
            const recovered = await paymentRecovery.recoverByQuery(record, input.clock.now());
            return recovered.record.state === 'CONFIRMED'
              ? { kind: 'CONFIRMED', providerOperationRef: recovered.record.providerOperationRef ?? 'unknown' }
              : { kind: 'NOT_FOUND' };
          },
        },
        input.clock.now(),
        'HUMAN',
      );
      const evidenceId = sealRecoveryTransition(input.vault, input.clock, {
        exceptionId,
        fromState: row.recoveryState,
        toState: 'EXTERNAL_RESULT_CONFIRMED',
        actor: 'system',
        note: `query_${queried.proposal.reason}`,
      });
      const confirmed = markExternalResultConfirmed(row, input.clock.now(), evidenceId);
      return store.put(confirmed);
    },

    async safeRetry(exceptionId: string, workerId: string): Promise<SettlementException> {
      const lease = await store.claimLease({
        exceptionId,
        workerId,
        now: input.clock.now(),
        leaseMs: 30_000,
      });
      if (lease !== 'acquired') {
        throw new Error('recovery worker lease held');
      }
      const row = await store.get(exceptionId);
      if (!row) {
        throw new Error('exception not found');
      }
      if (!row.retryEligible) {
        throw new Error('retry not eligible');
      }
      const op = await paymentRecovery.store.get(row.settlementInstruction.operationId);
      if (!op) {
        throw new Error('linked operation not found');
      }
      const refused = await refuseBlindRetry(op);
      if (refused.code === QUERY_REQUIRED_BEFORE_RETRY) {
        throw new Error(QUERY_REQUIRED_BEFORE_RETRY);
      }
      const executing = beginRecoveryExecution(row, input.clock.now());
      return store.put(executing);
    },

    planCompensationFor(comp: CompensationExecutionIntent) {
      const ready = compensationReadyForPosting(planCompensation(comp), comp.authority);
      if (!ready.ready) {
        throw new Error(ready.reason);
      }
      return planCompensation(comp);
    },

    async approveAndRecover(exceptionId: string, authorityVerified: boolean): Promise<SettlementException> {
      if (!authorityVerified) {
        throw new Error('recovery requires appropriate authority');
      }
      const row = await store.get(exceptionId);
      if (!row) {
        throw new Error('exception not found');
      }
      const pending = row.recoveryState === 'COMPENSATION_REQUIRED' ? markApprovalPending(row, input.clock.now()) : row;
      const executing = beginRecoveryExecution(pending, input.clock.now());
      return store.put(executing);
    },

    async resolve(exceptionId: string): Promise<SettlementException> {
      const row = await store.get(exceptionId);
      if (!row) {
        throw new Error('exception not found');
      }
      const evidenceId = sealRecoveryTransition(input.vault, input.clock, {
        exceptionId,
        fromState: row.recoveryState,
        toState: 'RESOLVED',
        actor: 'human',
        note: 'exception_resolved',
      });
      const resolved = resolveException(row, input.clock.now(), evidenceId);
      return store.put(resolved);
    },

    async releaseReservationIfAllowed(exceptionId: string) {
      const row = await store.get(exceptionId);
      if (!row) {
        throw new Error('exception not found');
      }
      const uncertain = row.financialExposure.some((e) => e.uncertainExternal);
      const decision = mayReleaseReservation({
        recoveryState: row.recoveryState,
        failureClassification: row.failureClassification,
        uncertainExternal: uncertain,
        externalResultConfirmed: row.recoveryState === 'EXTERNAL_RESULT_CONFIRMED' || row.recoveryState === 'RESOLVED',
      });
      return Object.freeze({ released: decision.allowed, reason: decision.reason });
    },

    async opsConsole() {
      return buildOpsConsoleSnapshot(store, emergency, input.clock.now());
    },
  });
}

export function settlementDraftFromPayment(
  payment: PaymentRecoveryDraft,
  operation: OperationExecutionRecord,
  input: {
    readonly exceptionId: string;
    readonly failureClassification: SettlementException['failureClassification'];
    readonly lastConfirmedState: string;
    readonly reservationId: string | null;
    readonly now: string;
    readonly rail?: SettlementException['settlementInstruction']['settlementRail'];
    readonly uncertainExternal?: boolean;
  },
): SettlementExceptionDraft {
  const rail = input.rail ?? 'ACH';
  return Object.freeze({
    exceptionId: input.exceptionId,
    settlementInstruction: Object.freeze({
      instructionId: payment.paymentId,
      operationId: operation.operationId,
      idempotencyKey: operation.idempotencyKey,
      institutionId: 'inst_sim',
      providerId: payment.providerId,
      settlementRail: rail,
      currency: payment.currency,
      amountMinor: payment.amountMinor,
    }),
    affectedLegs: Object.freeze([
      Object.freeze({
        legIndex: 0,
        legId: `leg_${payment.paymentId}`,
        direction: 'DEBIT',
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        rail,
        lastConfirmedState: input.lastConfirmedState,
      }),
    ]),
    financialExposure: Object.freeze([
      Object.freeze({
        currency: payment.currency,
        amountMinor: payment.amountMinor,
        reservationHeld: input.reservationId !== null,
        uncertainExternal: input.uncertainExternal ?? true,
      }),
    ]),
    lastConfirmedState: input.lastConfirmedState,
    failureClassification: input.failureClassification,
    reservationId: input.reservationId,
    now: input.now,
  });
}

export async function markCompensationPath(
  store: SettlementExceptionStore,
  exceptionId: string,
  now: string,
): Promise<SettlementException> {
  const row = await store.get(exceptionId);
  if (!row) {
    throw new Error('exception not found');
  }
  const next = markCompensationRequired(row, now);
  return store.put(next);
}