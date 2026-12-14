import {
  ingestScopedReceipt,
  type ScopedReceipt,
  type ScopedReceiptAggregate,
} from '../receipt/scoped-receipt.ts';

import {
  ensureObjectAggregate,
  isAcceptPayloadConflict,
  type DurableAcceptStore,
} from './accept-store.ts';
import {
  ACCEPT_PAYLOAD_MISMATCH,
  SimulatedAcceptCrash,
  freezeAcceptRecord,
  isTerminalAcceptState,
  type AcceptCrashPoint,
  type AcceptDraft,
  type AcceptOperationRecord,
  type AcceptOutcome,
} from './accept-types.ts';

export type AcceptPorts = {
  readonly store: DurableAcceptStore;
  readonly crashAt?: AcceptCrashPoint | undefined;
  /** Observable hook for tests; invoked only when a new object apply runs. */
  readonly onObjectApply?: ((objectKey: string) => void) | undefined;
};

function maybeCrash(point: AcceptCrashPoint, crashAt: AcceptCrashPoint | undefined): void {
  if (crashAt === point) {
    throw new SimulatedAcceptCrash(point);
  }
}

async function markRollback(
  store: DurableAcceptStore,
  record: AcceptOperationRecord,
  reason: string,
  now: string,
): Promise<AcceptOperationRecord> {
  return store.updateAccept(
    freezeAcceptRecord({
      ...record,
      state: 'ROLLED_BACK',
      rollbackReason: reason,
      lastUpdatedAt: now,
    }),
  );
}

async function applyReceiptToObject(
  store: DurableAcceptStore,
  record: AcceptOperationRecord,
  receipt: ScopedReceipt,
  ports: AcceptPorts,
): Promise<ScopedReceiptAggregate> {
  const aggregate = await ensureObjectAggregate(store, record.objectKey);
  if (aggregate.receipts_by_id.has(receipt.receipt_id)) {
    return aggregate;
  }
  const ingested = ingestScopedReceipt(aggregate, receipt, record.issuerKind);
  if (!ingested.ok) {
    throw Object.assign(new Error(ingested.error.code), { ingestError: ingested.error });
  }
  await store.saveObjectAggregate(ingested.value);
  await store.incrementObjectApplyCount(record.objectKey, record.acceptId);
  ports.onObjectApply?.(record.objectKey);
  return ingested.value;
}

async function persistProgress(
  store: DurableAcceptStore,
  record: AcceptOperationRecord,
  patch: Partial<
    Pick<AcceptOperationRecord, 'state' | 'objectApplied' | 'receiptRecorded' | 'lastUpdatedAt'>
  >,
): Promise<AcceptOperationRecord> {
  return store.updateAccept(
    freezeAcceptRecord({
      ...record,
      ...patch,
    }),
  );
}

/**
 * Durable accept of a scoped receipt against an offline object key.
 * Commits the STAGED row before mutating in-memory aggregate state.
 */
export async function acceptInboundReceipt(
  ports: AcceptPorts,
  draft: AcceptDraft,
): Promise<AcceptOutcome> {
  maybeCrash('BEFORE_STAGED_COMMIT', ports.crashAt);

  const staged = await ports.store.stageAccept(draft);
  if (isAcceptPayloadConflict(staged)) {
    return { ok: false, failure: staged };
  }

  maybeCrash('AFTER_STAGED_COMMIT', ports.crashAt);

  if (isTerminalAcceptState(staged.state)) {
    return { ok: true, record: staged, replay: true };
  }

  const receiptOwner = await ports.store.receiptOwner(draft.receipt.receipt_id);
  if (receiptOwner !== undefined && receiptOwner !== draft.acceptId) {
    await markRollback(ports.store, staged, 'DUPLICATE_RECEIPT_ID', draft.stagedAt);
    return { ok: false, failure: { code: 'DUPLICATE_RECEIPT_ID', receiptId: draft.receipt.receipt_id } };
  }

  return continueAcceptFromRecord(ports, staged, draft.receipt, draft.stagedAt, false);
}

async function continueAcceptFromRecord(
  ports: AcceptPorts,
  record: AcceptOperationRecord,
  receipt: ScopedReceipt,
  now: string,
  fromRecovery: boolean,
): Promise<AcceptOutcome> {
  if (isTerminalAcceptState(record.state)) {
    return { ok: true, record, replay: fromRecovery };
  }

  let current = record;
  if (current.state === 'STAGED') {
    current = await persistProgress(ports.store, current, {
      state: 'APPLYING',
      lastUpdatedAt: now,
    });
  }

  if (!current.objectApplied) {
    maybeCrash('BEFORE_OBJECT_APPLY', ports.crashAt);
    try {
      await applyReceiptToObject(ports.store, current, receipt, ports);
    } catch (error) {
      const reason =
        error instanceof Error && 'ingestError' in error
          ? String((error as Error & { ingestError: { code: string } }).ingestError.code)
          : error instanceof Error
            ? error.message
            : 'accept_apply_failed';
      await markRollback(ports.store, current, reason, now);
      return { ok: false, failure: { code: 'ACCEPT_INGEST_FAILED', reason } };
    }
    current = await persistProgress(ports.store, current, {
      objectApplied: true,
      lastUpdatedAt: now,
    });
  }

  maybeCrash('AFTER_OBJECT_APPLY_BEFORE_RECEIPT_RECORD', ports.crashAt);

  if (!current.receiptRecorded) {
    const bind = await ports.store.bindReceiptToAccept(receipt.receipt_id, current.acceptId);
    if (bind === 'bound' || bind === 'already_bound') {
      current = await persistProgress(ports.store, current, {
        receiptRecorded: true,
        lastUpdatedAt: now,
      });
    }
  }

  maybeCrash('AFTER_RECEIPT_RECORD_BEFORE_APPLIED_COMMIT', ports.crashAt);

  if (current.state !== 'APPLIED') {
    current = await persistProgress(ports.store, current, {
      state: 'APPLIED',
      lastUpdatedAt: now,
    });
  }

  maybeCrash('AFTER_APPLIED_COMMIT', ports.crashAt);

  return { ok: true, record: current, replay: fromRecovery };
}

export async function resumeAcceptOperation(
  ports: Omit<AcceptPorts, 'crashAt'>,
  record: AcceptOperationRecord,
  receipt: ScopedReceipt,
  now: string,
): Promise<AcceptOutcome> {
  const replay = await continueAcceptFromRecord(
    { ...ports, crashAt: undefined },
    record,
    receipt,
    now,
    true,
  );
  if (!replay.ok && 'failure' in replay) {
    return replay;
  }
  return replay;
}

export function acceptPayloadMismatchError(): Error {
  const error = new Error(ACCEPT_PAYLOAD_MISMATCH);
  error.name = ACCEPT_PAYLOAD_MISMATCH;
  return error;
}